// Build the lazy-loaded search corpus from the same catalogue as the shelf.
// One entry per unit, with a bounded text excerpt so search stays a few MB.

import { readFileSync, writeFileSync } from "node:fs";
import { CATALOGUE } from "../lib/catalogue.mjs";

const books = JSON.parse(readFileSync(new URL("../rebuild-src/src/data/books.json", import.meta.url), "utf8"));
const bySlug = new Map(books.map((book) => [book.slug, book]));
const MAX_TEXT = 4000;

const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
const entries = [];

for (const book of CATALOGUE) {
  const source = bySlug.get(book.slug);
  if (!source) continue;
  for (const unit of source.units || []) {
    const text = clean((unit.blocks || []).flatMap((block) => block.lines || []).join(" ")).slice(0, MAX_TEXT);
    if (!text && !unit.title) continue;
    entries.push({
      title: unit.title || book.title,
      author: book.author,
      book: book.title,
      genre: book.genre,
      href: `/book/${book.slug}/${unit.index}/`,
      text,
    });
  }
}

writeFileSync(new URL("../search-index.json", import.meta.url), JSON.stringify(entries));
console.log(`search index: ${entries.length} units from ${CATALOGUE.length} works, ${(Buffer.byteLength(JSON.stringify(entries)) / 1024 / 1024).toFixed(2)} MB`);
