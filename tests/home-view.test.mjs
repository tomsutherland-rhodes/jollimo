import test from "node:test";
import assert from "node:assert/strict";
import { homeView } from "../lib/home-view.mjs";

const now = new Date().toISOString();

test("reader home leads with the club's book, then the week", () => {
  const html = homeView({
    profile: {
      books: [{ title: "Frankenstein", progress: 0.42, chaptersStarted: 2, minutes: 44, notes: 9, last: now, continueAt: "/frankenstein/" }],
      notes: [{ at: now }],
    },
    assignments: [{ unit: "The Prelude", section: "Tuesday group", due: "2026-12-15", started: false, noted: false, readerHref: "/book/frankenstein/2/" }],
    week: { rating: 6.2, readingMinutes: 44, notes: 1, replies: 0, lifetime: { rating: 6.9 } },
    penName: "Reader One",
  });
  assert.match(html, /Your reading\./);
  assert.match(html, /this week/);
  assert.match(html, /your club is reading/i);
  assert.match(html, /The Prelude/);
  assert.ok(html.indexOf("your club is reading") < html.indexOf("this week"));
  assert.ok(html.indexOf("home-main") < html.indexOf("home-notes"));
});

test("reader home gives a calm start when there is nothing yet", () => {
  const html = homeView({ profile: { books: [], notes: [] }, assignments: [], week: {}, penName: "New Reader" });
  assert.match(html, /Start where you are/);
  assert.match(html, /No book open yet/);
  assert.match(html, /Choose your first book/);
});
