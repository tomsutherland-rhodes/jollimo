// CLUB SCORES — cooperation 45, annotation 30, engagement 25. Reading is tracked elsewhere and never scored.
//
// A snapshot is taken weekly; the board reads the newest one. Counting rule everywhere: the second reader is what counts.
// A club needs three readers to be ranked and above the league median on two axes to be eligible for first place.

import * as store from "./store.mjs";

const WINDOW_DAYS = 7;
const CAP = 10;
const QUORUM = 3;
const LEAGUE_SIZE = 6;
const weights = { cooperation: 0.45, annotation: 0.3, engagement: 0.25 };
const isoDaysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString();

const pctRank = (value, values) => {
  if (values.length <= 1) return 100;
  const sorted = [...values].sort((a, b) => a - b);
  const below = sorted.filter((entry) => entry < value).length;
  const equal = sorted.filter((entry) => entry === value).length;
  return Math.round(((below + (equal - 1) / 2) / (sorted.length - 1)) * 100);
};

export async function computeSnapshot(windowDays = WINDOW_DAYS) {
  const since = isoDaysAgo(windowDays);
  // A scoring snapshot must be all-or-nothing: a failed read throws and no
  // snapshot is published, rather than publishing a misleading low/zero board.
  const clubs = await store.restAll(`/clubs?active=is.true&select=*&order=id.asc`);
  if (!clubs.length) return { takenAt: new Date().toISOString(), ranked: [], unranked: [] };

  const members = await store.restAll(`/club_members?select=club_id,account_id,role&order=club_id.asc,account_id.asc`);
  const accountIds = [...new Set(members.map((member) => member.account_id))];
  const accounts = accountIds.length ? await store.restAll(`/accounts?id=in.(${accountIds.join(",")})&select=id,role,pen_name&order=id.asc`) : [];
  const roleById = new Map(accounts.map((account) => [account.id, account.role]));
  const penById = new Map(accounts.map((account) => [account.id, account.pen_name || "a reader"]));

  const notes = accountIds.length
    ? await store.restAll(`/notes?account_id=in.(${accountIds.join(",")})&created_at=gte.${since}&select=id,account_id,unit,parent_id,thread_id,shared,held_at,deleted_at&order=id.asc`)
    : [];
  const liveNotes = notes.filter((note) => note.shared && !note.held_at && !note.deleted_at);
  const noteById = new Map(liveNotes.map((note) => [note.id, note]));
  const noteAuthor = new Map(liveNotes.map((note) => [note.id, note.account_id]));

  const lifts = accountIds.length
    ? await store.restAll(`/lifts?account_id=in.(${accountIds.join(",")})&created_at=gte.${since}&select=note_id,account_id&order=created_at.asc,account_id.asc,note_id.asc`)
    : [];
  const traces = accountIds.length
    ? await store.restAll(`/traces?account_id=in.(${accountIds.join(",")})&status=eq.listed&created_at=gte.${since}&select=id,account_id&order=id.asc`)
    : [];
  const clubTexts = await store.restAll(`/club_texts?added_at=gte.${since}&select=club_id,book,added_by&order=added_at.asc,club_id.asc,book.asc`);

  // all shared notes in the window, so engagement can count the second reader even when they are outside the club
  const allNotes = await store.restAll(`/notes?created_at=gte.${since}&shared=is.true&deleted_at=is.null&held_at=is.null&select=id,account_id,parent_id,thread_id,unit&order=id.asc`);
  const threadOf = new Map();
  for (const note of allNotes) {
    const root = note.thread_id || note.parent_id || note.id;
    const thread = threadOf.get(root) || { participants: new Set(), notes: [] };
    thread.participants.add(note.account_id);
    thread.notes.push(note);
    threadOf.set(root, thread);
  }

  const results = [];
  for (const club of clubs) {
    const readers = members.filter((member) => member.club_id === club.id && roleById.get(member.account_id) !== "teacher").map((member) => member.account_id);
    const readerSet = new Set(readers);
    const memberAxis = new Map(readers.map((id) => [id, { cooperation: 0, annotation: 0, engagement: 0 }]));

    // cooperation — common reads, lifts given outside, traces kept
    const liftsByNote = new Map();
    for (const lift of lifts) {
      if (!readerSet.has(lift.account_id)) continue;
      const list = liftsByNote.get(lift.note_id) || [];
      list.push(lift.account_id);
      liftsByNote.set(lift.note_id, list);
    }
    let commonReads = 0;
    for (const [noteId, lifters] of liftsByNote) {
      const unique = [...new Set(lifters)];
      if (unique.length < 2) continue;
      commonReads += 1;
      for (const lifter of unique) memberAxis.get(lifter).cooperation += 3;
    }
    for (const lift of lifts) {
      if (!readerSet.has(lift.account_id)) continue;
      if (noteAuthor.has(lift.note_id) && !readerSet.has(noteAuthor.get(lift.note_id))) memberAxis.get(lift.account_id).cooperation += 1;
    }
    for (const trace of traces) {
      if (readerSet.has(trace.account_id)) memberAxis.get(trace.account_id).cooperation += 1;
    }
    const textsOpened = clubTexts.filter((text) => text.club_id === club.id).length;

    // annotation — surviving notes, and notes another reader lifted
    const answered = new Map();
    for (const lift of lifts) {
      if (!noteAuthor.has(lift.note_id)) continue;
      const author = noteAuthor.get(lift.note_id);
      if (lift.account_id !== author) answered.set(lift.note_id, (answered.get(lift.note_id) || 0) + 1);
    }
    for (const note of liveNotes) {
      if (!readerSet.has(note.account_id)) continue;
      memberAxis.get(note.account_id).annotation += 1;
      if (answered.has(note.id)) memberAxis.get(note.account_id).annotation += 2;
    }

    // engagement — threads with a second reader, and replies that got a reply
    let engagedThreads = 0;
    for (const thread of threadOf.values()) {
      if (thread.participants.size < 2) continue;
      const participants = [...thread.participants].filter((id) => readerSet.has(id));
      if (!participants.length) continue;
      engagedThreads += 1;
      for (const id of participants) memberAxis.get(id).engagement += 2;
    }
    for (const note of allNotes) {
      if (!readerSet.has(note.account_id)) continue;
      const isReply = Boolean(note.parent_id);
      const gotReply = allNotes.some((child) => child.parent_id === note.id);
      if (isReply && gotReply) memberAxis.get(note.account_id).engagement += 2;
    }

    const sumAxis = (axis) => [...memberAxis.values()].reduce((total, entry) => total + Math.min(CAP, entry[axis]), 0);
    const divisor = Math.sqrt(Math.max(QUORUM, readers.length));
    const cooperation = Math.round(((sumAxis("cooperation") / divisor) + textsOpened * 2) * 100) / 100;
    const annotation = Math.round((sumAxis("annotation") / divisor) * 100) / 100;
    const engagement = Math.round((sumAxis("engagement") / divisor) * 100) / 100;

    results.push({
      clubId: club.id,
      name: club.name,
      readers: readers.length,
      cooperation,
      annotation,
      engagement,
      raw: weights.cooperation * cooperation + weights.annotation * annotation + weights.engagement * engagement,
      commonReads,
      textsOpened,
      answeredNotes: answered.size,
      engagedThreads,
    });
  }

  const ranked = results.filter((club) => club.readers >= QUORUM).sort((a, b) => b.raw - a.raw);
  const unranked = results.filter((club) => club.readers < QUORUM);
  for (let index = 0; index < ranked.length; index += 1) ranked[index].league = Math.floor(index / LEAGUE_SIZE) + 1;

  const takenAt = new Date().toISOString();
  const rows = [];
  for (let league = 1; league <= Math.ceil(ranked.length / LEAGUE_SIZE); league += 1) {
    const cohort = ranked.filter((club) => club.league === league);
    const coopValues = cohort.map((club) => club.cooperation);
    const annValues = cohort.map((club) => club.annotation);
    const engValues = cohort.map((club) => club.engagement);
    for (const club of cohort) {
      club.coopPct = pctRank(club.cooperation, coopValues);
      club.annPct = pctRank(club.annotation, annValues);
      club.engPct = pctRank(club.engagement, engValues);
      club.overall = Math.round((weights.cooperation * club.coopPct + weights.annotation * club.annPct + weights.engagement * club.engPct) * 10) / 10;
      club.eligible = [club.coopPct, club.annPct, club.engPct].filter((value) => value > 50).length >= 2;
    }
    const ordered = [...cohort].sort((a, b) => (Number(b.eligible) - Number(a.eligible)) || (b.overall - a.overall));
    ordered.forEach((club, index) => { club.position = index + 1; });
  }

  for (const club of ranked) {
    rows.push({
      club_id: club.clubId, taken_at: takenAt, window_days: windowDays, readers: club.readers,
      cooperation: club.cooperation, annotation: club.annotation, engagement: club.engagement,
      coop_pct: club.coopPct, ann_pct: club.annPct, eng_pct: club.engPct, overall: club.overall,
      league: club.league, position: club.position, eligible: club.eligible,
      common_reads: club.commonReads, texts_opened: club.textsOpened, answered_notes: club.answeredNotes, engaged_threads: club.engagedThreads,
    });
  }
  if (rows.length) await store.restCall("/club_scores", { method: "POST", body: rows, prefer: "return=minimal" });

  return { takenAt, ranked, unranked };
}

export async function latestBoard() {
  const latest = await store.restCall("/club_scores?select=taken_at&order=taken_at.desc&limit=1").catch(() => []);
  if (!latest.length) return null;
  const takenAt = latest[0].taken_at;
  const rows = await store.restCall(`/club_scores?taken_at=eq.${encodeURIComponent(takenAt)}&select=*&order=league.asc,position.asc`).catch(() => []);
  if (!rows.length) return null;
  const clubs = await store.restCall(`/clubs?id=in.(${[...new Set(rows.map((row) => row.club_id))].join(",")})&select=id,name,section_id`).catch(() => []);
  const byId = new Map(clubs.map((club) => [club.id, club]));
  const leagues = new Map();
  for (const row of rows) {
    const entry = { ...row, name: byId.get(row.club_id)?.name || "a club" };
    const list = leagues.get(row.league) || [];
    list.push(entry);
    leagues.set(row.league, list);
  }
  const totals = rows.reduce((total, row) => ({
    commonReads: total.commonReads + row.common_reads,
    textsOpened: total.textsOpened + row.texts_opened,
    answeredNotes: total.answeredNotes + row.answered_notes,
    engagedThreads: total.engagedThreads + row.engaged_threads,
  }), { commonReads: 0, textsOpened: 0, answeredNotes: 0, engagedThreads: 0 });
  return { takenAt, leagues: [...leagues.entries()].sort((a, b) => a[0] - b[0]).map(([league, clubs]) => ({ league, clubs })), totals };
}
