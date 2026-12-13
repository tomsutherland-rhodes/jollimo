// PHASE 1 — one public catalogue: dedupe existing works, remove fragments,
// add the unique AP works, archive duplicate book records.
//
// Public identity is (normalized title, normalized author), not slug.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CATALOGUE } from "../lib/catalogue.mjs";

const ROOT = process.cwd();
const CAT_PATH = join(ROOT, "lib", "catalogue.mjs");
const BOOKS_PATH = join(ROOT, "rebuild-src", "src", "data", "books.json");
const OUT = join(ROOT, "migrations", "phase1");
mkdirSync(OUT, { recursive: true });

const REMOVE = new Set([
  "araby",
  "hope",
  "poem-andrew-marvell-to-his-coy-mistress",
  "poem-emily-dickinson-because-i-could-not-stop-for-death",
  "poem-emily-dickinson-i-m-nobody-who-are-you",
  "poem-gerard-manley-hopkins-god-s-grandeur",
  "poem-percy-bysshe-shelley-ozymandias",
  "poem-thomas-hardy-the-darkling-thrush",
]);

const books = JSON.parse(readFileSync(BOOKS_PATH, "utf8"));
const norm = (value) =>
  String(value || "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^a-z0-9]+/g, "");
const keyOf = (row) => `${norm(row.title)}::${norm(row.author)}`;
const rank = (work) => [/-2$/.test(work.slug) ? 1 : 0, -(work.units?.length || 0), work.slug];

// 1. Dedupe the existing catalogue, keeping the least-suffixed, richest work.
const base = CATALOGUE.filter((work) => !REMOVE.has(work.slug)).sort((a, b) => {
  const ra = rank(a);
  const rb = rank(b);
  return ra[0] - rb[0] || ra[1] - rb[1] || ra[2].localeCompare(rb[2]);
});
const seen = new Map();
const deduped = [];
const catalogueDuplicates = [];
for (const work of base) {
  const key = keyOf(work);
  if (seen.has(key)) {
    catalogueDuplicates.push({
      removed: work.slug,
      canonical: seen.get(key),
      title: work.title,
      author: work.author,
    });
  } else {
    seen.set(key, work.slug);
    deduped.push(work);
  }
}

// 2. Add AP only where a (title, author) identity is not already present.
const apBooks = books.filter((book) => book.slug.startsWith("ap-"));
const apUnique = [];
const apDuplicates = [];
for (const book of apBooks) {
  const existing = seen.get(keyOf(book));
  if (existing) {
    apDuplicates.push({ ap: book.slug, canonical: existing, title: book.title, author: book.author });
  } else {
    apUnique.push(book);
  }
}

const next = [...deduped];
for (const book of apUnique.sort((a, b) => a.title.localeCompare(b.title))) {
  next.push({
    slug: book.slug,
    title: book.title,
    author: book.author,
    genre: book.genre || (book.units.length > 10 ? "poetry" : "prose"),
    units: (book.units || []).map((unit, offset) => ({
      index: Number(unit.index) || offset + 1,
      title: unit.title,
      words: unit.words,
    })),
  });
}

// 3. Mark duplicate book records; keep AP rights/collection metadata.
const duplicateSlugs = new Set([
  ...catalogueDuplicates.map((row) => row.removed),
  ...apDuplicates.map((row) => row.ap),
]);
for (const book of books) {
  if (book.slug.startsWith("ap-")) {
    book.collection = "AP English Literature";
    book.rights = "Public domain in the US (AP corpus)";
  }
  if (duplicateSlugs.has(book.slug)) book.catalogue_status = "archive_duplicate";
  else if (book.slug.startsWith("ap-")) book.catalogue_status = "public";
}

// 4. Validate the one-catalogue invariant.
const finalSeen = new Map();
for (const work of next) {
  const key = keyOf(work);
  if (finalSeen.has(key)) throw new Error(`duplicate public work: ${finalSeen.get(key)} / ${work.slug} (${key})`);
  finalSeen.set(key, work.slug);
}
if (!next.length) throw new Error("empty catalogue");

// 5. Back up, then write.
const backup = join(OUT, "before");
mkdirSync(backup, { recursive: true });
writeFileSync(join(backup, "catalogue.mjs"), readFileSync(CAT_PATH));
writeFileSync(join(backup, "books.json"), readFileSync(BOOKS_PATH));

writeFileSync(
  CAT_PATH,
  `// GENERATED catalogue — one public catalogue, deduplicated by (title, author).\nexport const CATALOGUE = ${JSON.stringify(next, null, 2)};\n`,
);
writeFileSync(BOOKS_PATH, JSON.stringify(books, null, 2));

const report = {
  phase: 1,
  generated_at: new Date().toISOString(),
  before: {
    catalogue_works: CATALOGUE.length,
    books: books.length,
    ap_books: apBooks.length,
  },
  removed_catalogue_fragments: CATALOGUE.filter((work) => REMOVE.has(work.slug)).map((work) => work.slug),
  removed_catalogue_duplicates: catalogueDuplicates,
  ap_unique: apUnique.length,
  ap_duplicates: apDuplicates,
  after: {
    catalogue_works: next.length,
    catalogue_units: next.reduce((sum, work) => sum + (work.units?.length || 0), 0),
    books: books.length,
    public_books: books.filter((book) => book.catalogue_status !== "archive_duplicate").length,
    archived_duplicate_books: books.filter((book) => book.catalogue_status === "archive_duplicate").length,
    redirects_needed: duplicateSlugs.size + REMOVE.size,
  },
  catalogue_hash: createHash("sha256").update(readFileSync(CAT_PATH)).digest("hex"),
  books_hash: createHash("sha256").update(readFileSync(BOOKS_PATH)).digest("hex"),
};
writeFileSync(join(OUT, "ap-merge.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
