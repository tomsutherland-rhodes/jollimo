import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { ENGAGED_IDLE_WINDOW_MS, planEngagedBeat } from "../lib/engaged-beats.mjs";

await import(pathToFileURL(join(process.cwd(), "rebuild-src/public/engaged-time.js")).href);
const { createClock, HEARTBEAT_INTERVAL_MS, MAX_CREDIT_MS } = globalThis.JollimoEngagedTime;

test("engaged clock exports the agreed constants", () => {
  assert.equal(HEARTBEAT_INTERVAL_MS, 5000);
  assert.equal(MAX_CREDIT_MS, 8000);
  assert.equal(ENGAGED_IDLE_WINDOW_MS, 120000);
});

test("visible, focused reading with interaction earns the elapsed time", () => {
  let t = 0;
  const clock = createClock({ now: () => t, visible: true, focused: true });
  t = 5000;
  assert.equal(clock.take().activeMs, 5000);
  t = 5000 + 4000;
  clock.activity();
  t += 5000;
  const sample = clock.take();
  assert.equal(sample.activeMs, 9000);
  assert.equal(sample.idle, false);
});

test("a visible idle tab earns only the 120-second grace period, then nothing", () => {
  let t = 0;
  let total = 0;
  const clock = createClock({ now: () => t, visible: true, focused: true });
  let idleDueAt = null;
  for (t = 5000; t <= 140000; t += 5000) {
    const sample = clock.take();
    total += sample.activeMs;
    if (sample.idleDue) idleDueAt = t;
  }
  assert.equal(total, 120000);
  assert.equal(idleDueAt, 120000);
  clock.activity();
  t += 5000;
  assert.equal(clock.take().activeMs, 5000);
});

test("blur and hidden stop credit at the boundary and returning never backfills", () => {
  let t = 0;
  const clock = createClock({ now: () => t, visible: true, focused: true });
  t = 5000;
  assert.equal(clock.take().activeMs, 5000);
  t = 10000;
  clock.setFocused(false);
  assert.equal(clock.take().activeMs, 5000);
  t = 70000;
  clock.setFocused(true);
  t = 75000;
  assert.equal(clock.take().activeMs, 5000, "focus alone must not count the unfocused gap");

  t = 80000;
  clock.setVisible(false);
  assert.equal(clock.take().activeMs, 5000);
  t = 140000;
  clock.setVisible(true);
  t = 145000;
  assert.equal(clock.take().activeMs, 0, "visibility alone must not restart an idle-expired clock");
});

test("a delayed timer after sleep cannot credit the unobserved gap", () => {
  let t = 0;
  const clock = createClock({ now: () => t });
  t = 300000;
  const sample = clock.take();
  assert.equal(sample.activeMs, 120000);
  assert.equal(sample.idleDue, true);
});

test("activity after the idle pause starts a fresh segment at the interaction", () => {
  let t = 0;
  const clock = createClock({ now: () => t });
  t = 130000;
  assert.equal(clock.take().activeMs, 120000);
  clock.activity();
  t = 135000;
  const sample = clock.take();
  assert.equal(sample.activeMs, 5000);
  assert.equal(sample.idle, false);
});

const validBeat = { beatVersion: "1", activeMs: 5200, activityAgeMs: 1500, beatId: "beat-2f3c9a7e-01", previousSeconds: 10, needSeconds: 100, gapSeconds: 5 };

test("old protocol ticks are refused and get no credit", () => {
  assert.deepEqual(planEngagedBeat({ ...validBeat, beatVersion: "" }), { allowed: false, credited: 0, reason: "upgrade" });
  assert.deepEqual(planEngagedBeat({ ...validBeat, beatId: "x" }), { allowed: false, credited: 0, reason: "beat-id" });
  assert.deepEqual(planEngagedBeat({ ...validBeat, activeMs: 0 }), { allowed: false, credited: 0, reason: "idle" });
  assert.deepEqual(planEngagedBeat({ ...validBeat, activityAgeMs: 130001 }), { allowed: false, credited: 0, reason: "activity-stale" });
});

test("engaged seconds are capped at eight and by remaining need; event seconds equal progress gained", () => {
  let plan = planEngagedBeat({ ...validBeat, activeMs: 60000, gapSeconds: null });
  assert.equal(plan.credited, 8);
  assert.equal(plan.seconds, 18);
  plan = planEngagedBeat({ ...validBeat, previousSeconds: 59.5, activeMs: 5000, needSeconds: 60 });
  assert.equal(plan.credited, 0.5);
  assert.equal(plan.seconds, 60);
  plan = planEngagedBeat({ ...validBeat, previousSeconds: 60, activeMs: 5000, needSeconds: 60 });
  assert.equal(plan.credited, 0);
  assert.equal(plan.reason, "complete");
});

test("wall gap bounds recent credit but a fresh engaged beat can resume after a long idle gap", () => {
  let plan = planEngagedBeat({ ...validBeat, gapSeconds: 0.2, activeMs: 5000 });
  assert.equal(plan.credited, 0.7);
  // Rapid beats cannot outrun wall-clock time: 2 s spacing credits at most 2 s.
  plan = planEngagedBeat({ ...validBeat, gapSeconds: 2, activeMs: 2000 });
  assert.equal(plan.credited, 2);
  plan = planEngagedBeat({ ...validBeat, gapSeconds: 120, activeMs: 5000 });
  assert.equal(plan.credited, 5);
  assert.equal(plan.gapReset, true);
  assert.equal(plan.reason, "gap-reset");
});
