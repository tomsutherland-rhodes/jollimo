// READER STANDING 鈥?the game layer, made visible.
//
// A reader's rating is built from what other readers do with their reading:
// helpful votes received, lifts, traces, notes, replies, and upheld downvotes cast.
// A downvote counts only after a steward upholds it in /review. The note still
// loses score; the downvoter gains judgment. A failed review costs the voter.

import * as store from "./store.mjs";

const POINT_SCALE = 25; // 25 points in a week = 10/10
const CACHE_MS = 60 * 1000;
const cache = new Map();

const isoDaysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString();
const round1 = (value) => Math.round(value * 10) / 10;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const ratingOf = (points) => round1(clamp((points / POINT_SCALE) * 10, 0, 10));

// Reported weekly scores run Monday 00:00 to Sunday 23:59 UTC.
const startOfWeek = () => {
  const now = new Date();
  const mondayOffset = (now.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - mondayOffset)).toISOString();
};

async function load(key, since, { reading = false, accountIds = [] } = {}) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  const jobs = [
    store.restCall(`/notes?created_at=gte.${since}&deleted_at=is.null&select=id,account_id,created_at,parent_id,shared,held_at,tag&limit=5000`).catch(() => []),
    store.restCall(`/votes?created_at=gte.${since}&select=id,note_id,voter_id,value,q,created_at&limit=10000`).catch(() => []),
    store.restCall(`/lifts?created_at=gte.${since}&select=note_id,account_id,created_at&limit=5000`).catch(() => []),
    store.restCall(`/traces?status=eq.listed&created_at=gte.${since}&select=id,account_id,created_at&limit=5000`).catch(() => []),
    store.restCall(`/reviews?created_at=gte.${since}&select=vote_id,outcome,reviewed_by,created_at&limit=10000`).catch(() => []),
    store.restCall(`/events?kind=eq.claim-award&at=gte.${since}&select=account_id,meta&limit=10000`).catch(() => []),
  ];
  if (reading && accountIds.length) {
    const ids = accountIds.map(encodeURIComponent).join(",");
    jobs.push(store.restCall(`/events?kind=eq.beat&account_id=in.(${ids})&at=gte.${since}&select=account_id,seconds&limit=100000`).catch(() => []));
  }
  const [notes, votes, lifts, traces, reviews, claimEvents = [], beats = []] = await Promise.all(jobs);
  const data = { notes, votes, lifts, traces, reviews, claimEvents, beats };
  cache.set(key, { at: Date.now(), data });
  return data;
}

function scoresFor(accountIds, data) {
  const wanted = new Set(accountIds);
  const live = data.notes.filter((note) => note.shared && !note.held_at && !note.deleted_at && !/^(claim|challenge|claim-verdict|checkpoint|checkpoint-judgment|gloss-debate):/.test(String(note.tag || "")));
  const noteById = new Map(live.map((note) => [note.id, note]));
  const authorOf = new Map(live.map((note) => [note.id, note.account_id]));

  const reviewByVote = new Map(data.reviews.filter((review) => review.reviewed_by).map((review) => [review.vote_id, review]));
  const votesByNote = new Map();
  for (const vote of data.votes) {
    if (!noteById.has(vote.note_id)) continue;
    const list = votesByNote.get(vote.note_id) || [];
    list.push(vote);
    votesByNote.set(vote.note_id, list);
  }

  const scores = new Map(accountIds.map((id) => [id, {
    id, helpful: 0, upheld: 0, failed: 0, lifts: 0, traces: 0, notes: 0, replies: 0, receivedDown: 0,
    readingSeconds: 0, readingPoints: 0, notePoints: 0, peerPoints: 0, claimPoints: 0, points: 0,
  }]));

  for (const beat of data.beats || []) {
    if (wanted.has(beat.account_id)) scores.get(beat.account_id).readingSeconds += Number(beat.seconds) || 0;
  }

  for (const pool of votesByNote.values()) {
    const up = pool.filter((vote) => Number(vote.value) === 1);
    const down = pool.filter((vote) => Number(vote.value) === -1);
    const author = authorOf.get(pool[0].note_id);
    for (const vote of up) {
      if (!wanted.has(author)) continue;
      scores.get(author).helpful += 1;
    }
    for (const vote of down) {
      const review = reviewByVote.get(vote.id);
      if (!review) continue;
      if (review.outcome === "upheld") {
        if (wanted.has(author)) scores.get(author).receivedDown += 1;
        if (wanted.has(vote.voter_id)) scores.get(vote.voter_id).upheld += 1;
      } else if (review.outcome === "failed" && wanted.has(vote.voter_id)) {
        scores.get(vote.voter_id).failed += 1;
        scores.get(vote.voter_id).upheld -= 1;
      }
    }
  }

  for (const note of live) {
    if (!wanted.has(note.account_id)) continue;
    const row = scores.get(note.account_id);
    if (note.parent_id) row.replies += 1;
    else row.notes += 1;
  }

  for (const lift of data.lifts) {
    const author = authorOf.get(lift.note_id);
    if (author && wanted.has(author) && lift.account_id !== author) scores.get(author).lifts += 1;
  }
  for (const trace of data.traces) {
    if (wanted.has(trace.account_id)) scores.get(trace.account_id).traces += 1;
  }

  for (const event of data.claimEvents || []) {
    if (wanted.has(event.account_id)) {
      scores.get(event.account_id).claimPoints += Number(event.meta?.points || 0);
    }
  }

  for (const row of scores.values()) {
    row.claimPoints = Math.min(8, row.claimPoints);
    // Reading is the floor of the score: 100 minutes in the week earns 4/10.
    row.readingPoints = Math.min(10, (row.readingSeconds / 60) / 10);
    // Annotation practice: a root note is real work; replies count less.
    row.notePoints = Math.min(8, row.notes * 1.25 + row.replies * 0.5);
    // Peer response is the ceiling, not the only way to move.
    row.peerPoints = Math.max(0, Math.min(7,
      row.helpful * 1.5 + row.lifts * 2 + row.traces * 1 + row.upheld * 1.5 - row.receivedDown,
    ));
    row.points = Math.max(0, row.readingPoints + row.notePoints + row.peerPoints + row.claimPoints);
    row.readingMinutes = Math.round(row.readingSeconds / 60);
    row.rating = ratingOf(row.points);
  }
  return [...scores.values()].sort((a, b) => b.rating - a.rating || b.points - a.points || a.id.localeCompare(b.id));
}

export async function weeklyEvidenceFor({ accountIds = [] } = {}) {
  if (!accountIds.length) return { peerNotes: [], claims: [] };
  const since = startOfWeek();
  const wanted = new Set(accountIds);
  const [votes, awards] = await Promise.all([
    store.restCall(`/votes?created_at=gte.${encodeURIComponent(since)}&select=id,note_id,voter_id,value,created_at&limit=10000`).catch(() => []),
    store.restCall(`/events?kind=eq.claim-award&at=gte.${encodeURIComponent(since)}&select=account_id,meta&limit=1000`).catch(() => []),
  ]);
  const helpfulByNote = new Map();
  for (const vote of votes) {
    if (Number(vote.value) !== 1) continue;
    helpfulByNote.set(vote.note_id, (helpfulByNote.get(vote.note_id) || 0) + 1);
  }
  const noteIds = [...helpfulByNote.keys()];
  const notes = noteIds.length
    ? await store.restCall(`/notes?id=in.(${noteIds.map(encodeURIComponent).join(",")})&deleted_at=is.null&held_at=is.null&shared=is.true&select=id,account_id,unit,quote,body,created_at&limit=1000`).catch(() => [])
    : [];
  const peerNotes = notes
    .filter((note) => wanted.has(note.account_id))
    .map((note) => ({ ...note, helpful: helpfulByNote.get(note.id) || 0 }))
    .sort((a, b) => b.helpful - a.helpful)
    .slice(0, 8);
  const claimAwards = awards.filter((event) => wanted.has(event.account_id) && event.meta?.claim);
  const claimIds = [...new Set(claimAwards.map((event) => event.meta.claim))];
  const claimNotes = claimIds.length
    ? await store.restCall(`/notes?id=in.(${claimIds.map(encodeURIComponent).join(",")})&deleted_at=is.null&select=id,account_id,unit,quote,body&limit=500`).catch(() => [])
    : [];
  const claimById = new Map(claimNotes.map((note) => [note.id, note]));
  const claims = claimAwards
    .filter((event) => claimById.has(event.meta.claim))
    .map((event) => ({ ...claimById.get(event.meta.claim), points: Number(event.meta.points) || 0, role: event.meta.role || "claim" }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 8);
  const authorIds = [...new Set([...peerNotes, ...claims].map((row) => row.account_id))];
  const authors = authorIds.length
    ? await store.restCall(`/accounts?id=in.(${authorIds.map(encodeURIComponent).join(",")})&select=id,pen_name&limit=200`).catch(() => [])
    : [];
  const names = new Map(authors.map((row) => [row.id, row.pen_name || "a reader"]));
  return {
    peerNotes: peerNotes.map((note) => ({ ...note, penName: names.get(note.account_id) || "a reader" })),
    claims: claims.map((claim) => ({ ...claim, penName: names.get(claim.account_id) || "a reader" })),
  };
}

export async function weeklyStanding(accountIds) {
  const data = await load("week", startOfWeek(), { reading: true, accountIds });
  return scoresFor(accountIds, data);
}

export async function lifetimeStanding(accountIds) {
  const data = await load("lifetime", isoDaysAgo(3650));
  return scoresFor(accountIds, data);
}

export function standingForIds(accountIds) {
  return Promise.all([weeklyStanding(accountIds), lifetimeStanding(accountIds)]).then(([week, allTime]) => {
    const allById = new Map(allTime.map((row) => [row.id, row]));
    return week.map((row, index) => ({ ...row, weekRank: index + 1, lifetime: allById.get(row.id) || row }));
  });
}

export function rating(value) {
  return round1(clamp(Number(value) || 0, 0, 10));
}
