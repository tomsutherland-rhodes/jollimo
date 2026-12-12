import test from "node:test";
import assert from "node:assert/strict";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { scoresFor, rating, startOfWeek } from "../lib/reputation.mjs";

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

test("the GPA counts a work at 80% completion, not at first contact", () => {
  const target = CATALOGUE.find((entry) => entry.slug === "dolls-house");
  assert.ok(target);
  const unitAt = (index) => {
    const unit = target.units[index];
    return `${target.slug}::${unit.index || index + 1}::${unit.title}`;
  };
  const requirements = target.units.map((_, index) => ({ unit: unitAt(index), leaf: 0, need: 100 }));
  const rowsAt = (lastSeconds) => target.units.map((_, index) => ({
    account_id: account,
    unit: unitAt(index),
    leaf: 0,
    seconds: index < target.units.length - 1 ? 100 : lastSeconds,
    last_beat: now,
  }));
  assert.equal(rows(data({ reading: rowsAt(20), requirements })).completedWorks, 1);
  assert.equal(rows(data({ reading: rowsAt(19), requirements })).completedWorks, 0);
});

test("the week starts on Monday in Shanghai", () => {
  const start = new Date(startOfWeek());
  assert.equal(start.getUTCDay(), 0); // Sunday 16:00 UTC = Monday 00:00 Shanghai
  assert.equal(start.getUTCHours(), 16);
});
