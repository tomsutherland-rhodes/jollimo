// READER STANDING — the public weekly GPA and its private evidence.
//
// GPA is a 0–10 composite of three bounded components:
//   reading 6.0 · annotation 2.5 · connection 1.5
// There is no peer-popularity component and no hidden total cap.
// The week runs Monday 00:00 to Sunday 23:59 Asia/Shanghai.
// Reading minutes include offline-synced reading; it is reviewed work too.

import * as store from "./store.mjs";

const CACHE_MS = 60 * 1000;
const cache = new Map();
const inflight = new Map();
const globalCache = new Map();
const globalInflight = new Map();
const SHANGHAI_MS = 8 * 60 * 60 * 1000;

const isoDaysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString();
const round1 = (value) => Math.round(value * 10) / 10;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Do not cache a partial standing: store.restAll propagates a failed page, so
// loadGlobal/load reject and leave the 60-second cache untouched.
const restAll = (path) => store.restAll(path);

export function startOfWeek() {
  const local = new Date(Date.now() + SHANGHAI_MS);
  const mondayOffset = (local.getUTCDay() + 6) % 7;
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - mondayOffset);
  return new Date(midnight - SHANGHAI_MS).toISOString();
}

export function rating(value) {
  return round1(clamp(Number(value) || 0, 0, 10));
}

export function invalidateStandingCache() {
  cache.clear();
  globalCache.clear();
}

async function loadGlobal(since) {
  const cacheKey = `global:${since}`;
  const hit = globalCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  if (globalInflight.has(cacheKey)) return globalInflight.get(cacheKey);
  const promise = (async () => {
    const [notes, votes, lifts, traces, reviews, links, requirements] = await Promise.all([
      restAll(`/notes?created_at=gte.${encodeURIComponent(since)}&deleted_at=is.null&select=id,account_id,created_at,parent_id,shared,held_at,tag,unit&order=id.asc`),
      restAll(`/votes?created_at=gte.${encodeURIComponent(since)}&select=id,note_id,voter_id,value,q,created_at&order=id.asc`),
      restAll(`/lifts?created_at=gte.${encodeURIComponent(since)}&select=note_id,account_id,created_at&order=created_at.asc,account_id.asc,note_id.asc`),
      restAll(`/traces?status=eq.listed&created_at=gte.${encodeURIComponent(since)}&select=id,account_id,created_at&order=id.asc`),
      restAll(`/reviews?created_at=gte.${encodeURIComponent(since)}&select=vote_id,outcome,reviewed_by,created_at&order=created_at.asc,id.asc`),
      restAll(`/intertext_links?created_at=gte.${encodeURIComponent(since)}&status=in.(listed,contested)&select=account_id,created_at&order=created_at.asc,id.asc`),
      restAll("/leaf_requirements?select=unit,leaf,need&order=unit.asc,leaf.asc"),
    ]);
    const data = { notes, votes, lifts, traces, reviews, links, requirements };
    globalCache.set(cacheKey, { at: Date.now(), data });
    return data;
  })();
  globalInflight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    globalInflight.delete(cacheKey);
  }
}

async function load(key, since, accountIds = []) {
  const cacheKey = `${key}:${since}:${[...accountIds].sort().join(",")}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  if (inflight.has(cacheKey)) return inflight.get(cacheKey);
  const promise = (async () => {
    const ids = accountIds.map(encodeURIComponent).join(",");
    const [global, beats, gameSessions, offlineBeats, workReads] = await Promise.all([
      loadGlobal(since),
      ids ? restAll(`/events?kind=eq.beat&account_id=in.(${ids})&at=gte.${encodeURIComponent(since)}&select=account_id,seconds,at&order=id.asc`) : Promise.resolve([]),
      ids ? restAll(`/events?kind=eq.game-session&account_id=in.(${ids})&at=gte.${encodeURIComponent(since)}&select=account_id,seconds,at&order=id.asc`) : Promise.resolve([]),
      ids ? restAll(`/events?kind=eq.beat-offline&account_id=in.(${ids})&at=gte.${encodeURIComponent(since)}&select=account_id,seconds,at&order=id.asc`) : Promise.resolve([]),
      ids ? restAll(`/events?kind=eq.work-read&account_id=in.(${ids})&at=gte.${encodeURIComponent(since)}&select=account_id,unit,at&order=id.asc`) : Promise.resolve([]),
    ]);
    const data = { since, ...global, beats, gameSessions, offlineBeats, workReads };
    cache.set(cacheKey, { at: Date.now(), data });
    return data;
  })();
  inflight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inflight.delete(cacheKey);
  }
}

const bookOfUnit = (unit) => String(unit || "").split("::")[0] || String(unit || "");

function completedWorksFor(accountId, data) {
  // Count works whose FIRST crossing of the read threshold happened in this
  // period, not works that merely had a heartbeat while being re-read.
  return new Set((data.workReads || [])
    .filter((event) => event.account_id === accountId && String(event.at || "") >= data.since)
    .map((event) => bookOfUnit(event.unit))
    .filter(Boolean)).size;
}

export function scoresFor(accountIds, data) {
  const wanted = new Set(accountIds);
  // Only annotations that passed the safety review and are shared with the
  // class earn annotation credit; private/unreviewed drafts never do.
  const live = data.notes.filter((note) => note.shared === true && !note.held_at && !/^(claim|challenge|claim-verdict|checkpoint|checkpoint-judgment|gloss-debate):/.test(String(note.tag || "")));
  const noteById = new Map(live.filter((note) => note.shared).map((note) => [note.id, note]));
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
    id,
    helpful: 0, upheld: 0, failed: 0, lifts: 0, traces: 0, notes: 0, replies: 0, receivedDown: 0,
    readingSeconds: 0, readingMinutes: 0, completedWorks: 0, gameSeconds: 0, gameMinutes: 0, gameComplete: false,
    firstNotes: 0, furtherNotes: 0, links: 0,
    readingScore: 0, annotationScore: 0, connectionScore: 0,
    points: 0, rating: 0, readingDays: 0, dailySeconds: {},
  }]));

  const trackDaily = new Date(data.since).getTime() >= Date.now() - 14 * 86400000;
  const dayKey = (value) => {
    const time = Date.parse(value || "");
    return Number.isFinite(time) ? new Date(time + 8 * 3600000).toISOString().slice(0, 10) : "";
  };
  for (const beat of data.beats || []) {
    if (!wanted.has(beat.account_id)) continue;
    const row = scores.get(beat.account_id);
    const seconds = Number(beat.seconds) || 0;
    row.readingSeconds += seconds;
    if (trackDaily && beat.at) {
      const key = dayKey(beat.at);
      if (key) row.dailySeconds[key] = (row.dailySeconds[key] || 0) + seconds;
    }
  }
  for (const beat of data.offlineBeats || []) {
    if (!wanted.has(beat.account_id)) continue;
    const row = scores.get(beat.account_id);
    const seconds = Number(beat.seconds) || 0;
    row.readingSeconds += seconds;
    if (trackDaily && beat.at) {
      const key = dayKey(beat.at);
      if (key) row.dailySeconds[key] = (row.dailySeconds[key] || 0) + seconds;
    }
  }
  for (const game of data.gameSessions || []) {
    if (!wanted.has(game.account_id)) continue;
    const row = scores.get(game.account_id);
    row.gameSeconds += Number(game.seconds) || 0;
    row.gameComplete = true;
    if (trackDaily && game.at) {
      const key = dayKey(game.at);
      if (key) row.dailySeconds[key] = (row.dailySeconds[key] || 0) + (Number(game.seconds) || 0);
    }
  }

  for (const pool of votesByNote.values()) {
    const up = pool.filter((vote) => Number(vote.value) === 1);
    const down = pool.filter((vote) => Number(vote.value) === -1);
    const author = authorOf.get(pool[0].note_id);
    for (const vote of up) if (wanted.has(author)) scores.get(author).helpful += 1;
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

  const firstByBook = new Map();
  for (const note of live) {
    if (!wanted.has(note.account_id)) continue;
    const row = scores.get(note.account_id);
    if (note.parent_id) row.replies += 1;
    else row.notes += 1;
    if (note.parent_id) {
      row.furtherNotes += 1;
    } else {
      const book = bookOfUnit(note.unit);
      if (!firstByBook.has(note.account_id)) firstByBook.set(note.account_id, new Set());
      const set = firstByBook.get(note.account_id);
      if (set.has(book)) row.furtherNotes += 1;
      else { set.add(book); row.firstNotes += 1; }
    }
  }

  for (const link of data.links || []) {
    if (wanted.has(link.account_id)) scores.get(link.account_id).links += 1;
  }

  for (const row of scores.values()) {
    row.gameMinutes = Math.round(row.gameSeconds / 60);
    row.readingSeconds += row.gameSeconds;
    row.readingMinutes = Math.round(row.readingSeconds / 60);
    row.completedWorks = completedWorksFor(row.id, data);
    row.readingScore = round1(4 * Math.min(1, row.readingMinutes / 120) + 2 * Math.min(1, row.completedWorks / 5));
    const annotationUnits = row.firstNotes + row.furtherNotes * 0.25;
    row.annotationScore = round1(2.5 * Math.min(1, annotationUnits / 10));
    row.connectionScore = round1(1.5 * Math.min(1, row.links / 3));
    row.points = round1(row.readingMinutes + row.completedWorks * 10 + row.firstNotes * 6 + row.furtherNotes * 2 + row.links * 8);
    row.rating = rating(row.readingScore + row.annotationScore + row.connectionScore);
    row.readingDays = Object.values(row.dailySeconds).filter((seconds) => seconds > 0).length;
  }
  return [...scores.values()].sort((a, b) => b.rating - a.rating || b.points - a.points || a.id.localeCompare(b.id));
}

export async function weeklyEvidenceFor({ accountIds = [] } = {}) {
  if (!accountIds.length) return { peerNotes: [], claims: [] };
  const since = startOfWeek();
  const wanted = new Set(accountIds);
  const [votes, awards] = await Promise.all([
    store.restAll(`/votes?created_at=gte.${encodeURIComponent(since)}&select=id,note_id,voter_id,value,created_at&limit=10000`).catch(() => []),
    store.restAll(`/events?kind=eq.claim-award&at=gte.${encodeURIComponent(since)}&select=account_id,meta&limit=1000`).catch(() => []),
  ]);
  const helpfulByNote = new Map();
  for (const vote of votes) {
    if (Number(vote.value) !== 1) continue;
    helpfulByNote.set(vote.note_id, (helpfulByNote.get(vote.note_id) || 0) + 1);
  }
  const noteIds = [...helpfulByNote.keys()];
  const notes = noteIds.length
    ? await store.restAll(`/notes?id=in.(${noteIds.map(encodeURIComponent).join(",")})&deleted_at=is.null&held_at=is.null&shared=is.true&select=id,account_id,unit,quote,body,created_at&limit=1000`).catch(() => [])
    : [];
  const peerNotes = notes
    .filter((note) => wanted.has(note.account_id))
    .map((note) => ({ ...note, helpful: helpfulByNote.get(note.id) || 0 }))
    .sort((a, b) => b.helpful - a.helpful)
    .slice(0, 8);
  // Net award events per claim/account, excluding fully reversed awards and
  // never showing the negative reversal events as separate "+points" rows.
  const netAwards = new Map();
  for (const event of awards) {
    if (!wanted.has(event.account_id) || !event.meta?.claim) continue;
    const role = String(event.meta.role || "claim");
    const baseRole = role.startsWith("reversal:") ? (event.meta.reversalOf || "claim") : role;
    const key = `${event.meta.claim}|${event.account_id}`;
    const entry = netAwards.get(key) || { claim: event.meta.claim, account_id: event.account_id, points: 0, role: baseRole };
    entry.points += Number(event.meta.points) || 0;
    if (!role.startsWith("reversal:")) entry.role = baseRole;
    netAwards.set(key, entry);
  }
  const claimAwards = [...netAwards.values()].filter((entry) => entry.points > 0);
  const claimIds = [...new Set(claimAwards.map((entry) => entry.claim))];
  const claimNotes = claimIds.length
    ? await store.restCall(`/notes?id=in.(${claimIds.map(encodeURIComponent).join(",")})&deleted_at=is.null&select=id,account_id,unit,quote,body&limit=500`).catch(() => [])
    : [];
  const claimById = new Map(claimNotes.map((note) => [note.id, note]));
  const claims = claimAwards
    .filter((entry) => claimById.has(entry.claim))
    .map((entry) => ({ ...claimById.get(entry.claim), points: entry.points, role: entry.role }))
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
  const data = await load("week", startOfWeek(), accountIds);
  return scoresFor(accountIds, data);
}

export async function lifetimeStanding(accountIds) {
  const data = await load("lifetime", isoDaysAgo(3650), accountIds);
  return scoresFor(accountIds, data);
}

export function standingForIds(accountIds) {
  return Promise.all([weeklyStanding(accountIds), lifetimeStanding(accountIds)]).then(([week, allTime]) => {
    const allById = new Map(allTime.map((row) => [row.id, row]));
    return week.map((row, index) => ({ ...row, weekRank: index + 1, lifetime: allById.get(row.id) || row }));
  });
}
