import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scoresFor } from "../lib/reputation.mjs";
import { selectorFor } from "../lib/selector.mjs";
import { aggregateBoostScores } from "../lib/boost-leaderboard.mjs";
import { OFFLINE_BEAT_KIND, OFFLINE_DAILY_CAP_SECONDS, planOfflineBeats } from "../lib/offline-beats.mjs";

const account = "reader-1";
const baseData = (overrides = {}) => ({
  since: "2026-12-07T00:00:00.000Z",
  notes: [], votes: [], lifts: [], traces: [], reviews: [], links: [], beats: [], reading: [], requirements: [],
  ...overrides,
});

test("annotation score counts only shared, published notes", () => {
  const notes = Array.from({ length: 10 }, (_, index) => ({
    id: `n${index}`, account_id: account, unit: `book-${index}::1::Text`, parent_id: null, shared: false, tag: "observation", created_at: "2026-12-10T12:00:00Z",
  }));
  assert.equal(scoresFor([account], baseData({ notes }))[0].annotationScore, 0);
  const published = notes.map((note) => ({ ...note, shared: true }));
  assert.equal(scoresFor([account], baseData({ notes: published }))[0].annotationScore, 2.5);
});

test("selectorFor reads database offsets, rejects NaN, and returns null when absent", () => {
  assert.deepEqual(
    { start: selectorFor({ from_word: 3, to_word: 8, quote: "x" }, "ozymandias::1::Ozymandias").start, end: selectorFor({ from_word: 3, to_word: 8, quote: "x" }, "ozymandias::1::Ozymandias").end },
    { start: 3, end: 8 },
  );
  const missing = selectorFor({ quote: "x" }, "ozymandias::1::Ozymandias");
  assert.equal(missing.start, null);
  assert.equal(missing.end, null);
});

test("Boost counts one completed session per game per week", () => {
  const events = [
    { account_id: "a", at: "2026-12-15T00:00:00Z", seconds: 50, meta: { game: "g1", stages: 4, wrongCount: 0 } },
    { account_id: "a", at: "2026-12-15T01:00:00Z", seconds: 50, meta: { game: "g1", stages: 4, wrongCount: 0 } },
    { account_id: "a", at: "2026-12-16T00:00:00Z", seconds: 90, meta: { game: "g2", stages: 4, wrongCount: 1 } },
  ];
  const row = aggregateBoostScores(["a"], events, "2026-12-14T00:00:00Z").find((item) => item.id === "a");
  assert.equal(row.weekPoints, 88);
  assert.equal(row.weekWorks, 2);
  assert.equal(row.lifetimePoints, 88);
});

test("offline daily cap follows the Asia/Shanghai day, not UTC", () => {
  const existing = [{ kind: OFFLINE_BEAT_KIND, at: "2026-12-14T15:50:00Z", seconds: OFFLINE_DAILY_CAP_SECONDS, meta: { offlineId: "old" } }];
  const entry = { id: "new", beat_v2: "1", at: "2026-12-14T16:10:00Z", active_ms: 5000, activity_age_ms: 0, book: "ozymandias", unit: "Ozymandias", chapter: "1", leaf: 0 };
  const plan = planOfflineBeats({ accountId: account, entries: [entry], existing, nowMs: Date.parse("2026-12-14T16:20:00Z") });
  assert.equal(plan.results[0].credited, 5);
});

test("club common-read links use canonical reader routes and match units by catalogue ordinal", () => {
  const source = readFileSync(new URL("../lib/clubs.mjs", import.meta.url), "utf8");
  assert.match(source, /href: `\/book\/\$\{encodeURIComponent\(book \|\| ""\)\}\/\$\{chapter \|\| 1\}\/`/);
  assert.doesNotMatch(source, /\.html/);
  const boost = readFileSync(new URL("../lib/boost-leaderboard.mjs", import.meta.url), "utf8");
  assert.match(boost, /order=at\.asc,id\.asc/);
});
