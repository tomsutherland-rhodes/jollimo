import test from "node:test";
import assert from "node:assert/strict";
import {
  OFFLINE_BEAT_KIND,
  OFFLINE_DAILY_CAP_SECONDS,
  planOfflineBeats,
} from "../lib/offline-beats.mjs";

const now = Date.UTC(2026, 11, 22, 12, 0, 0);
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();

test("offline beats are a separate engagement event with the original time", () => {
  const at = iso(-10 * 60 * 1000);
  const plan = planOfflineBeats({
    accountId: "reader-1",
    nowMs: now,
    entries: [{ id: "client-beat-1", at, elapsed: 5.2, book: "hamlet", chapter: "1", unit: "Act I", leaf: 2, words: 900 }],
  });
  assert.equal(plan.results[0].credited, 5.2);
  assert.equal(plan.rows.length, 1);
  assert.equal(plan.rows[0].kind, OFFLINE_BEAT_KIND);
  assert.notEqual(plan.rows[0].kind, "beat");
  assert.equal(plan.rows[0].at, at);
  assert.equal(plan.rows[0].unit, "hamlet::1::Act I");
  assert.equal(plan.rows[0].seconds, 5.2);
  assert.deepEqual(plan.rows[0].meta, { offlineId: "client-beat-1", source: "offline", elapsed: 5.2 });
});

test("each offline beat credit is capped at eight seconds", () => {
  const plan = planOfflineBeats({
    accountId: "reader-1",
    nowMs: now,
    entries: [{ id: "client-beat-2", at: iso(-30000), elapsed: 900, book: "hamlet", chapter: "1", unit: "Act I" }],
  });
  assert.equal(plan.rows[0].seconds, 8);
  assert.equal(plan.results[0].credited, 8);
  assert.equal(plan.results[0].capped, undefined);
});

test("offline credit is capped at thirty minutes per UTC day", () => {
  const used = iso(-2 * 60 * 60 * 1000);
  const existing = [{ kind: OFFLINE_BEAT_KIND, at: used, seconds: OFFLINE_DAILY_CAP_SECONDS - 1, meta: { offlineId: "already-there" } }];
  const plan = planOfflineBeats({
    accountId: "reader-1",
    nowMs: now,
    existing,
    entries: [
      { id: "once", at: iso(-90 * 60 * 1000), elapsed: 8, book: "hamlet", chapter: "1", unit: "Act I" },
      { id: "twice", at: iso(-80 * 60 * 1000), elapsed: 8, book: "hamlet", chapter: "1", unit: "Act I" },
      { id: "yesterday", at: iso(-24 * 60 * 60 * 1000), elapsed: 8, book: "hamlet", chapter: "1", unit: "Act I" },
    ],
  });
  assert.equal(plan.rows.length, 2);
  assert.equal(plan.results.find((item) => item.id === "once").credited, 1);
  assert.equal(plan.results.find((item) => item.id === "once").capped, "daily");
  assert.equal(plan.results.find((item) => item.id === "twice").skipped, "daily-cap");
  assert.equal(plan.results.find((item) => item.id === "yesterday").credited, 8);
});

test("an offline beat id already in the event log is not credited twice", () => {
  const plan = planOfflineBeats({
    accountId: "reader-1",
    nowMs: now,
    existing: [{ kind: OFFLINE_BEAT_KIND, at: iso(-60000), seconds: 5, meta: { offlineId: "same-id" } }],
    entries: [{ id: "same-id", at: iso(-60000), elapsed: 5, book: "hamlet", chapter: "1", unit: "Act I" }],
  });
  assert.equal(plan.rows.length, 0);
  assert.deepEqual(plan.results[0], { id: "same-id", duplicate: true, credited: 0 });
});

test("stale or malformed beats are skipped and a future clock is clamped to now", () => {
  const plan = planOfflineBeats({
    accountId: "reader-1",
    nowMs: now,
    entries: [
      { id: "too-old", at: iso(-8 * 24 * 60 * 60 * 1000), elapsed: 5, book: "hamlet", chapter: "1", unit: "Act I" },
      { id: "no-time", at: "not-a-date", elapsed: 5, book: "hamlet", chapter: "1", unit: "Act I" },
      { id: "no-elapsed", at: iso(-1000), elapsed: 0, book: "hamlet", chapter: "1", unit: "Act I" },
      { id: "future", at: iso(24 * 60 * 60 * 1000), elapsed: 5, book: "hamlet", chapter: "1", unit: "Act I" },
    ],
  });
  assert.equal(plan.results.find((item) => item.id === "too-old").skipped, "when");
  assert.equal(plan.results.find((item) => item.id === "no-time").skipped, "when");
  assert.equal(plan.results.find((item) => item.id === "no-elapsed").skipped, "shape");
  assert.equal(plan.rows.length, 1);
  assert.equal(plan.rows[0].at, new Date(now).toISOString());
});
