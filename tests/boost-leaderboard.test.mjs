import test from "node:test";
import assert from "node:assert/strict";
import { aggregateBoostScores, boostStandingOrder, scoreCompletion, scoreGameEvent } from "../lib/boost-leaderboard.mjs";

test("Reading Boost scoring rewards solved stages and clean runs without punishing misses", () => {
  assert.deepEqual(scoreCompletion(4, 0), { stages: 4, base: 40, clean: true, bonus: 8, points: 48, wrongCount: 0 });
  assert.equal(scoreCompletion(4, 2).points, 40);
  assert.equal(scoreCompletion(23, 0).points, 276);
  assert.equal(scoreCompletion(4, null).points, 40);
});

test("legacy events without wrongCount earn base points only; registry stages are a fallback", () => {
  const legacy = scoreGameEvent({ at: "2026-12-15T00:00:00Z", unit: "the-waste-land", meta: { game: "the-waste-land", stages: 4 } });
  assert.equal(legacy.points, 40);
  assert.equal(legacy.clean, false);
  const clean = scoreGameEvent({ at: "2026-12-15T00:00:00Z", meta: { game: "the-waste-land", stages: 4, wrongCount: 0 } });
  assert.equal(clean.points, 48);
});

test("the board separates this week from lifetime and sorts by the selected range", () => {
  const events = [
    { account_id: "a", at: "2026-12-15T00:00:00Z", seconds: 50, meta: { game: "g1", stages: 4, wrongCount: 0 } },
    { account_id: "a", at: "2026-12-16T00:00:00Z", seconds: 90, meta: { game: "g2", stages: 4, wrongCount: 1 } },
    { account_id: "a", at: "2026-12-01T00:00:00Z", seconds: 60, meta: { game: "g3", stages: 4, wrongCount: 1 } },
    { account_id: "b", at: "2026-12-15T00:00:00Z", seconds: 90, meta: { game: "g4", stages: 23, wrongCount: 0 } },
  ];
  const rows = aggregateBoostScores(["a", "b", "c"], events, "2026-12-14T00:00:00Z");
  const a = rows.find((row) => row.id === "a");
  const b = rows.find((row) => row.id === "b");
  assert.equal(a.weekPoints, 88);
  assert.equal(a.weekWorks, 2);
  assert.equal(a.lifetimePoints, 128);
  assert.equal(a.weekSeconds, 140);
  assert.equal(b.weekPoints, 276);
  assert.equal(b.weekClean, 1);
  assert.equal(boostStandingOrder(rows, "week")[0].id, "b");
  assert.equal(boostStandingOrder(rows, "all")[0].id, "b");
  assert.equal(boostStandingOrder(rows, "all")[1].id, "a");
});
