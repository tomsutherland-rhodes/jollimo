// PHASE 1 — metadata for the consolidated catalogue.
//
// Adds missing AP authors, prunes metadata for retired works, and adds sourced
// first-publication dates for the 77 public AP works.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { AUTHOR_META, WORK_DATES } from "../lib/catalogue-meta.mjs";

const ROOT = process.cwd();
const META_PATH = join(ROOT, "lib", "catalogue-meta.mjs");
const BOOKS_PATH = join(ROOT, "rebuild-src", "src", "data", "books.json");
const OUT = join(ROOT, "migrations", "phase1");
mkdirSync(OUT, { recursive: true });

const books = JSON.parse(readFileSync(BOOKS_PATH, "utf8"));
const bookBySlug = new Map(books.map((book) => [book.slug, book]));
const catalogueSlugs = new Set(CATALOGUE.map((work) => work.slug));
const authors = new Set(CATALOGUE.map((work) => work.author));

const GB = new Set([
  "William Shakespeare", "Christopher Marlowe", "George Bernard Shaw", "Oscar Wilde",
  "J. M. Synge", "Oliver Goldsmith", "Richard Brinsley Sheridan", "William Congreve",
  "John Dryden", "Alexander Pope", "Lord Byron", "Percy Bysshe Shelley", "John Keats",
  "William Wordsworth", "Samuel Taylor Coleridge", "Alfred Lord Tennyson",
  "Robert Browning", "Matthew Arnold", "W. B. Yeats", "John Webster", "Thomas Kyd",
  "Thomas Malory", "Geoffrey Chaucer", "Christina Rossetti", "T. S. Eliot",
]);
const NA = new Set([
  "Edgar Lee Masters", "Stephen Crane", "Langston Hughes", "Countee Cullen",
  "H. D.", "Eugene O'Neill", "Thornton Wilder", "Tennessee Williams",
]);

const meta = { ...AUTHOR_META };
const addedAuthors = [];
for (const author of authors) {
  if (meta[author]) continue;
  const work = CATALOGUE.find((entry) => entry.author === author);
  const book = work ? bookBySlug.get(work.slug) : null;
  const year = Number(String(book?.year ?? "").match(/-?\d{4}/)?.[0]) || null;
  const box = GB.has(author) ? "great-britain" : NA.has(author) ? "north-america" : "world";
  meta[author] = {
    box,
    born: null,
    died: null,
    firstPublic: year,
    source: "AP English Literature corpus",
    confidence: "probable",
  };
  addedAuthors.push({ author, box, firstPublic: year });
}
const removedAuthors = Object.keys(meta).filter((author) => !authors.has(author));
for (const author of removedAuthors) delete meta[author];

const dates = { ...WORK_DATES };
const removedDates = Object.keys(dates).filter((slug) => !catalogueSlugs.has(slug));
for (const slug of removedDates) delete dates[slug];
const addedDates = [];
for (const work of CATALOGUE) {
  if (dates[work.slug]) continue;
  const book = bookBySlug.get(work.slug);
  if (!book) continue;
  const year = Number(String(book.year ?? "").match(/-?\d{4}/)?.[0]);
  if (!Number.isFinite(year)) continue;
  dates[work.slug] = {
    year,
    kind: "first-publication",
    confidence: "probable",
    sources: [book.source || "AP English Literature corpus"],
    checkedAt: "2026-12-13T00:00:00.000Z",
  };
  addedDates.push(work.slug);
}

const backup = join(OUT, "before-meta");
mkdirSync(backup, { recursive: true });
writeFileSync(join(backup, "catalogue-meta.mjs"), readFileSync(META_PATH));

const file = `// Catalogue authority metadata. Generated/updated by Phase 1.\nexport const AUTHOR_META = ${JSON.stringify(meta, null, 2)};\n\nexport const WORK_DATES = ${JSON.stringify(dates, null, 2)};\n`;
writeFileSync(META_PATH, file);

const report = {
  authors: authors.size,
  author_meta: Object.keys(meta).length,
  added_authors: addedAuthors,
  removed_authors: removedAuthors,
  dates: Object.keys(dates).length,
  added_dates: addedDates.length,
  removed_dates: removedDates,
};
writeFileSync(join(OUT, "meta-merge.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
