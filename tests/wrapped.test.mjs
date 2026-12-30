import test from "node:test";
import assert from "node:assert/strict";
import { summarizeWrapped, monthParts, shiftMonth } from "../lib/wrapped.mjs";

const events = [
  { at: "2026-01-02T02:00:00Z", unit: "hills-like-white-elephants::1::Hills Like White Elephants", seconds: 600 },
  { at: "2026-01-03T02:00:00Z", unit: "hills-like-white-elephants::1::Hills Like White Elephants", seconds: 300 },
];
const notes = [
  { unit: "hills-like-white-elephants::1::Hills Like White Elephants", tag: "Setting", quote: "North Richmond Street, being blind", body: "The street is a character in its own right." },
  { unit: "hills-like-white-elephants::1::Hills Like White Elephants", tag: "checkpoint:jollimo.checkpoint.araby.1.3", quote: "Summarise", body: "A boy waits." },
  { unit: "hills-like-white-elephants::1::Hills Like White Elephants", tag: "claim:s:setting", quote: "blind", body: "The street is blind." },
  { unit: "hills-like-white-elephants::1::Hills Like White Elephants", tag: "challenge:s:setting", quote: "blind", body: "Challenge." },
];
const definitions = [
  { word: "blind,", body: "without sight", language: "en" },
  { word: "blind.", body: "unseeing", language: "en" },
  { word: "stationtrain station", body: "station", language: "en" },
];

test("monthly wrapped totals, top book and day shape", () => {
  const stats = summarizeWrapped({ monthKey: "2026-01", events, notes, definitions, account: { pen_name: "Test Reader" } });
  assert.equal(stats.monthKey, "2026-01");
  assert.equal(stats.monthLabel, "January 2026");
  assert.equal(stats.minutes, 15);
  assert.equal(stats.activeDays, 2);
  assert.equal(stats.streak, 2);
  assert.equal(stats.books, 1);
  assert.equal(stats.notes, 4);
  assert.equal(stats.checkpoints, 1);
  assert.equal(stats.claims, 1);
  assert.equal(stats.challenges, 1);
  assert.equal(stats.topLens, "Setting");
  assert.equal(stats.topBook.slug, "hills-like-white-elephants");
  assert.equal(stats.topBook.lens, "Setting");
  assert.equal(stats.topWord, "blind");
  assert.equal(stats.days.length, 31);
  assert.equal(stats.days[1].minutes, 10);
  assert.equal(stats.days[2].minutes, 5);
  assert.equal(stats.line, "The street is a character in its own right.");
});

test("month navigation is monthly, not yearly", () => {
  assert.equal(monthParts("2026-12").label, "December 2026");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(monthParts("2026-13"), null);
});

test("month bounds are explicit Asia/Shanghai instants, independent of server timezone", () => {
  assert.equal(monthParts("2026-02").end, "2026-02-28T16:00:00.000Z");
  assert.equal(monthParts("2026-12").end, "2026-12-31T16:00:00.000Z");
  assert.equal(monthParts("2026-02").daysInMonth, 28);
  assert.equal(monthParts("2028-02").daysInMonth, 29);
});
