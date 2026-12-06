// CONTENT AUDIT — exact duplicate works vs legitimate title collisions.
//
// Run after `node scripts/build-content.mjs`.
// Exact normalized-text duplicates are a build failure. Same-title groups are reported
// because poems can legitimately share a title (A Book, Dawn, Hope, Sunset).

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const books = JSON.parse(readFileSync("src/data/books.json", "utf8"));
const normalizeText = (value) =>
  String(value || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");
const normalizeTitle = (value) =>
  String(value || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();

const byText = new Map();
for (const book of books) {
  const text = (book.units || []).map((unit) => unit.text || "").join("\n");
  const hash = createHash("sha256").update(normalizeText(text)).digest("hex");
  if (!byText.has(hash)) byText.set(hash, []);
  byText.get(hash).push(book);
}
const exactDuplicates = [...byText.values()].filter((group) => group.length > 1);

const byTitle = new Map();
for (const book of books) {
  const key = `${normalizeTitle(book.author)}|${normalizeTitle(book.title)}`;
  if (!byTitle.has(key)) byTitle.set(key, []);
  byTitle.get(key).push(book);
}
const titleCollisions = [...byTitle.values()].filter((group) => group.length > 1);

console.log(JSON.stringify({
  books: books.length,
  units: books.reduce((sum, book) => sum + book.units.length, 0),
  exactDuplicates: exactDuplicates.map((group) => group.map((book) => `${book.author} / ${book.title} / ${book.slug}`)),
  titleCollisions: titleCollisions.map((group) => group.map((book) => `${book.author} / ${book.title} / ${book.slug}`)),
}, null, 2));

if (exactDuplicates.length) {
  console.error(`FAIL: ${exactDuplicates.length} exact duplicate work(s) remain`);
  process.exit(1);
}
console.log("PASS: no exact duplicate works");
