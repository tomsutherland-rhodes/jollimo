import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { scoresFor, rating, startOfWeek } from "../lib/reputation.mjs";

const gatewaySource = readFileSync(new URL("../lib/gateway.mjs", import.meta.url), "utf8");
const reputationSource = readFileSync(new URL("../lib/reputation.mjs", import.meta.url), "utf8");
const account = "reader-1";
const book = "ozymandias";
const unit = "ozymandias::1::Ozymandias";
const since = "2026-12-07T00:00:00.000Z";
const now = "2026-12-10T12:00:00.000Z";
const fiveBooks = CATALOGUE
  .filter((entry) => entry.units?.length === 1)
  .slice(0, 5)
  .map((entry) => ({
    unit: `${entry.slug}::${entry.units[0].index || 1}::${entry.units[0].title}`,
    need: 16.3,
    row: {
      account_id: account,
      unit: `${entry.slug}::${entry.units[0].index || 1}::${entry.units[0].title}`,
      leaf: 0,
      seconds: 16.3,
      last_beat: now,
    },
  }));

function data(overrides = {}) {
  return {
    since,
    notes: [],
    votes: [],
    lifts: [],
    traces: [],
    reviews: [],
    links: [],
    beats: [],
    offlineBeats: [],
    reading: [],
    requirements: [{ unit, leaf: 0, need: 16.3 }],
    ...overrides,
  };
}

const rows = (payload) => scoresFor([account], payload)[0];

test("reading alone reaches 6.0, not 10", () => {
  const row = rows(data({
    beats: [{ account_id: account, seconds: 120 * 60 }],
    reading: fiveBooks.map((entry) => entry.row),
    requirements: fiveBooks.map((entry) => ({ unit: entry.unit, leaf: 0, need: entry.need })),
    workReads: fiveBooks.map((entry) => ({ account_id: account, unit: entry.unit.replace(/::.*$/, "::1"), at: now })),
  }));
  assert.equal(row.readingScore, 6);
  assert.equal(row.annotationScore, 0);
  assert.equal(row.connectionScore, 0);
  assert.equal(row.rating, 6);
});

test("annotation alone reaches 2.5, not 10", () => {
  const notes = Array.from({ length: 10 }, (_, index) => ({
    id: `n${index}`, account_id: account, unit: `book-${index}::1::Text`, parent_id: null, shared: true, tag: "observation", created_at: now,
  }));
  const row = rows(data({ notes }));
  assert.equal(row.annotationScore, 2.5);
  assert.equal(row.rating, 2.5);
});

test("connection alone reaches 1.5, not 10", () => {
  const row = rows(data({
    links: [
      { account_id: account, created_at: now },
      { account_id: account, created_at: now },
      { account_id: account, created_at: now },
    ],
  }));
  assert.equal(row.connectionScore, 1.5);
  assert.equal(row.rating, 1.5);
});

test("all three components add to 10.0", () => {
  const notes = Array.from({ length: 10 }, (_, index) => ({
    id: `n${index}`, account_id: account, unit: `book-${index}::1::Text`, parent_id: null, shared: true, tag: "observation", created_at: now,
  }));
  const row = rows(data({
    beats: [{ account_id: account, seconds: 120 * 60 }],
    reading: fiveBooks.map((entry) => entry.row),
    requirements: fiveBooks.map((entry) => ({ unit: entry.unit, leaf: 0, need: entry.need })),
    workReads: fiveBooks.map((entry) => ({ account_id: account, unit: entry.unit.replace(/::.*$/, "::1"), at: now })),
    notes,
    links: [
      { account_id: account, created_at: now },
      { account_id: account, created_at: now },
      { account_id: account, created_at: now },
    ],
  }));
  assert.equal(row.readingScore, 6);
  assert.equal(row.annotationScore, 2.5);
  assert.equal(row.connectionScore, 1.5);
  assert.equal(row.rating, 10);
});

test("peer votes do not change the GPA", () => {
  const note = { id: "n1", account_id: account, unit: "ozymandias::1::Ozymandias", parent_id: null, shared: true, tag: "observation", created_at: now };
  const row = rows(data({
    notes: [note],
    votes: [
      { id: "v1", note_id: "n1", voter_id: "other", value: 1, created_at: now },
      { id: "v2", note_id: "n1", voter_id: "other-2", value: 1, created_at: now },
    ],
  }));
  assert.equal(row.helpful, 2);
  assert.equal(row.rating, row.annotationScore);
});

test("the GPA is bounded at 0–10", () => {
  assert.equal(rating(11), 10);
  assert.equal(rating(-2), 0);
});

test("offline-synced reading counts in the weekly Reading score", () => {
  const row = rows(data({
    offlineBeats: [{ account_id: account, seconds: 60 * 60 }],
  }));
  assert.equal(row.readingMinutes, 60);
  assert.equal(row.readingScore, 2);
  assert.equal(row.rating, 2);
});

test("live and offline-synced reading minutes combine", () => {
  const row = rows(data({
    beats: [{ account_id: account, seconds: 60 * 60 }],
    offlineBeats: [{ account_id: account, seconds: 60 * 60 }],
  }));
  assert.equal(row.readingMinutes, 120);
  assert.equal(row.readingScore, 4);
});

test("weekly standing fetches offline-synced beats for the same account and week", () => {
  const start = reputationSource.indexOf("async function load(");
  const end = reputationSource.indexOf("const bookOfUnit");
  assert.ok(start >= 0 && end > start, "could not locate the weekly standing loader");
  const block = reputationSource.slice(start, end);
  assert.match(block, /\/events\?kind=eq\.beat-offline&account_id=in\.\(\$\{ids\}\)&at=gte\.\$\{encodeURIComponent\(since\)\}/);
});

test("the score badge's daily activity includes offline-synced reading", () => {
  const start = gatewaySource.indexOf("async function readingScorePayload(");
  const end = gatewaySource.indexOf("// In-memory per-instance limiter");
  assert.ok(start >= 0 && end > start, "could not locate the score badge payload");
  const block = gatewaySource.slice(start, end);
  assert.match(block, /\/events\?kind=in\.\(beat,beat-offline\)&account_id=eq\.\$\{encodeURIComponent\(account\.id\)\}/);
});

test("live retries check offline beats and offline sync clears the standing cache", () => {
  const liveStart = gatewaySource.indexOf('if (url.pathname === "/beat" && req.method === "POST")');
  const liveEnd = gatewaySource.indexOf('if (url.pathname === "/beat-offline"');
  assert.ok(liveStart >= 0 && liveEnd > liveStart, "could not locate the live beat route");
  assert.match(gatewaySource.slice(liveStart, liveEnd), /kind=in\.\(beat,beat-offline\)&meta->>beatId/);

  const offlineStart = gatewaySource.indexOf('if (url.pathname === "/beat-offline"');
  const offlineEnd = gatewaySource.indexOf("// ---------------------------------------------------------------- social");
  assert.ok(offlineStart >= 0 && offlineEnd > offlineStart, "could not locate the offline sync route");
  assert.match(gatewaySource.slice(offlineStart, offlineEnd), /store\.restCall\("\/events"[\s\S]*?invalidateStandingCache\(\)/);
});

test("the GPA counts a work when its first-completion event falls in the week, not when it is re-opened", () => {
  const target = CATALOGUE.find((entry) => entry.slug === "dolls-house");
  assert.ok(target);
  const unit = `${target.slug}::${target.units[0].index || 1}`;
  assert.equal(rows(data({ workReads: [{ account_id: account, unit, at: now }] })).completedWorks, 1);
  // A recent heartbeat on an already-finished work is not a completion event.
  assert.equal(rows(data({ reading: [{ account_id: account, unit, leaf: 0, seconds: 9999, last_beat: now }] })).completedWorks, 0);
});

test("the week starts on Monday in Shanghai", () => {
  const start = new Date(startOfWeek());
  assert.equal(start.getUTCDay(), 0); // Sunday 16:00 UTC = Monday 00:00 Shanghai
  assert.equal(start.getUTCHours(), 16);
});
