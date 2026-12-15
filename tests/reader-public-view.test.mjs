import test from "node:test";
import assert from "node:assert/strict";
import { publicReaderView } from "../lib/reader-public-view.mjs";

test("public reader profile shows safe stats and helpful-ranked comments", () => {
  const html = publicReaderView({
    person: { pen_name: "Test Reader" },
    section: "Room",
    standing: { rating: 7.5, readingScore: 4, annotationScore: 2, connectionScore: 1.5, helpful: 3, upheld: 1, lifetime: { rating: 6.5 } },
    notes: [{ id: "n1", unit: "book::1::Part 1", quote: "A quote", body: "A shared comment", tag: "observation", helpful: 4, created_at: "2026-12-15T00:00:00Z" }],
    books: [{ slug: "book", title: "A Book", author: "An Author", chapters: 3, notes: 1 }],
    stats: { booksOpened: 2, chaptersStarted: 5, sharedNotes: 7, helpful: 9 },
  });
  assert.match(html, /Test Reader/);
  assert.match(html, /books opened/);
  assert.match(html, /top annotations/);
  assert.match(html, /A shared comment/);
  assert.match(html, /4 helpful/);
  assert.match(html, /A Book/);
  assert.doesNotMatch(html, /reading time[^<]*\d/);
});
