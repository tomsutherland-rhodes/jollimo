import test from "node:test";
import assert from "node:assert/strict";
import { summarizeWrapped } from "../lib/wrapped.mjs";

const events = [
  { at: "2026-01-02T02:00:00Z", unit: "araby::1::Araby", seconds: 600 },
  { at: "2026-01-03T02:00:00Z", unit: "araby::1::Araby", seconds: 300 },
  { at: "2026-02-01T02:00:00Z", unit: "hills-like-white-elephants::1::Hills Like White Elephants", seconds: 900 },
];
const notes = [
  { unit: "araby::1::Araby", tag: "Setting", quote: "North Richmond Street, being blind", body: "The street is a character." },
  { unit: "araby::1::Araby", tag: "checkpoint:jollimo.checkpoint.araby.1.3", quote: "Summarise", body: "A boy waits." },
  { unit: "araby::1::Araby", tag: "claim:s:setting", quote: "blind", body: "The street is blind." },
  { unit: "araby::1::Araby", tag: "challenge:s:setting", quote: "blind", body: "Challenge." },
];
const definitions = [
  { word: "blind,", body: "without sight", language: "en" },
  { word: "blind.", body: "unseeing", language: "en" },
  { word: "stationtrain station", body: "station", language: "en" },
];

test("wrapped totals, top book and lens", () => {
  const stats = summarizeWrapped({ year: 2026, events, notes, definitions, account: { pen_name: "Test Reader" } });
  assert.equal(stats.minutes, 30);
  assert.equal(stats.activeDays, 3);
  assert.equal(stats.streak, 2);
  assert.equal(stats.books, 2);
  assert.equal(stats.notes, 4);
  assert.equal(stats.checkpoints, 1);
  assert.equal(stats.claims, 1);
  assert.equal(stats.challenges, 1);
  assert.equal(stats.topLens, "Setting");
  assert.equal(stats.topBook.slug, "araby");
  assert.equal(stats.topWord, "blind");
  assert.equal(stats.months[0].minutes, 15);
  assert.equal(stats.months[1].minutes, 15);
  assert.equal(stats.persona, "The Reader");
});
