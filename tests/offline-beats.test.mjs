import test from "node:test";
import assert from "node:assert/strict";
import { OFFLINE_BEAT_KIND, OFFLINE_DAILY_CAP_SECONDS, planOfflineBeats } from "../lib/offline-beats.mjs";

const now = Date.UTC(2026, 11, 22, 12, 0, 0);
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
const engaged = (id, at, activeMs = 5200, extra = {}) => ({ id, at, beat_v2: 1, active_ms: activeMs, activity_age_ms: 0, book: "hamlet", chapter: "1", unit: "Act I", ...extra });

test("offline beats are a separate engaged-v2 event with the original time", () => {
  const at = iso(-10 * 60 * 1000);
  const plan = planOfflineBeats({ accountId: "reader-1", nowMs: now, entries: [engaged("client-beat-1", at, 5200, { leaf: 2, words: 900 })] });
  assert.equal(plan.results[0].credited, 5.2);
  assert.equal(plan.rows.length, 1);
  assert.equal(plan.rows[0].kind, OFFLINE_BEAT_KIND);
  assert.notEqual(plan.rows[0].kind, "beat");
  assert.equal(plan.rows[0].at, at);
  assert.equal(plan.rows[0].unit, "hamlet::1::Act I");
  assert.equal(plan.rows[0].seconds, 5.2);
  assert.deepEqual(plan.rows[0].meta, { offlineId: "client-beat-1", source: "offline", version: 2, elapsed: 5.2, activeMs: 5200 });
});

test("old visibility-based queued beats are confirmed but receive no credit", () => {
  const plan = planOfflineBeats({ accountId: "reader-1", nowMs: now, entries: [engaged("old-visible", iso(-60000), undefined, { beat_v2: undefined, active_ms: undefined, elapsed: 900 })] });
  assert.equal(plan.rows.length, 0);
  assert.deepEqual(plan.results[0], { id: "old-visible", credited: 0, skipped: "unverified" });
});

test("each offline beat credit is capped at eight seconds", () => {
  const plan = planOfflineBeats({ accountId: "reader-1", nowMs: now, entries: [engaged("client-beat-2", iso(-30000), 900000)] });
  assert.equal(plan.rows[0].seconds, 8);
  assert.equal(plan.results[0].credited, 8);
  assert.equal(plan.results[0].capped, undefined);
});

test("offline credit is capped at thirty minutes per UTC day", () => {
  const existing = [{ kind: OFFLINE_BEAT_KIND, at: iso(-2 * 60 * 60 * 1000), seconds: OFFLINE_DAILY_CAP_SECONDS - 1, meta: { offlineId: "already-there" } }];
  const plan = planOfflineBeats({
    accountId: "reader-1", nowMs: now, existing,
    entries: [engaged("once", iso(-90 * 60 * 1000), 8000), engaged("twice", iso(-80 * 60 * 1000), 8000), engaged("yesterday", iso(-24 * 60 * 60 * 1000), 8000)],
  });
  assert.equal(plan.rows.length, 2);
  assert.equal(plan.results.find((item) => item.id === "once").credited, 1);
  assert.equal(plan.results.find((item) => item.id === "once").capped, "daily");
  assert.equal(plan.results.find((item) => item.id === "twice").skipped, "daily-cap");
  assert.equal(plan.results.find((item) => item.id === "yesterday").credited, 8);
});

test("an offline beat id already in the event log is not credited twice", () => {
  const plan = planOfflineBeats({
    accountId: "reader-1", nowMs: now,
    existing: [{ kind: OFFLINE_BEAT_KIND, at: iso(-60000), seconds: 5, meta: { offlineId: "same-id" } }],
    entries: [engaged("same-id", iso(-60000), 5000)],
  });
  assert.equal(plan.rows.length, 0);
  assert.deepEqual(plan.results[0], { id: "same-id", duplicate: true, credited: 0 });
});

test("a lost live response cannot be queued as a second offline credit for the same beat_id", () => {
  const plan = planOfflineBeats({
    accountId: "reader-1", nowMs: now,
    existing: [{ kind: "beat", at: iso(-60000), seconds: 5, meta: { version: 2, beatId: "live-beat-id-123" } }],
    entries: [engaged("new-outbox-id-123", iso(-60000), 5000, { beat_id: "live-beat-id-123" })],
  });
  assert.equal(plan.rows.length, 0);
  assert.deepEqual(plan.results[0], { id: "new-outbox-id-123", duplicate: true, credited: 0 });
});

test("two queued entries carrying the same original beat_id credit once", () => {
  const plan = planOfflineBeats({
    accountId: "reader-1", nowMs: now,
    entries: [engaged("outbox-a", iso(-60000), 5000, { beat_id: "shared-live-id-123" }), engaged("outbox-b", iso(-55000), 5000, { beat_id: "shared-live-id-123" })],
  });
  assert.equal(plan.rows.length, 1);
  assert.equal(plan.rows[0].meta.beatId, "shared-live-id-123");
  assert.equal(plan.results[1].duplicate, true);
});

test("stale or malformed beats are skipped and a future clock is clamped to now", () => {
  const plan = planOfflineBeats({
    accountId: "reader-1", nowMs: now,
    entries: [
      engaged("too-old", iso(-8 * 24 * 60 * 60 * 1000)),
      engaged("no-time", "not-a-date"),
      engaged("no-active", iso(-1000), 0),
      engaged("stale-activity", iso(-1000), 5000, { activity_age_ms: 999999 }),
      engaged("future", iso(24 * 60 * 60 * 1000)),
    ],
  });
  assert.equal(plan.results.find((item) => item.id === "too-old").skipped, "when");
  assert.equal(plan.results.find((item) => item.id === "no-time").skipped, "when");
  assert.equal(plan.results.find((item) => item.id === "no-active").skipped, "shape");
  assert.equal(plan.results.find((item) => item.id === "stale-activity").skipped, "shape");
  assert.equal(plan.rows.length, 1);
  assert.equal(plan.rows[0].at, new Date(now).toISOString());
});
