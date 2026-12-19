#!/usr/bin/env node
// Incrementally onboard the machine-local public-domain rhetoric catalogue into
// Jollimo. Dry-run by default; pass --apply to write.
//
// Set RHETORIC_CATALOGUE to the catalogue directory before running. The source CSV
// identifies the authoritative teaching set. Only works whose (title, author) are
// not already in the public CATALOGUE are added.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { AUTHOR_META, WORK_DATES } from "../lib/catalogue-meta.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CAT_ROOT = process.env.RHETORIC_CATALOGUE || "";
if (!CAT_ROOT) throw new Error("Set RHETORIC_CATALOGUE to the machine-local public-domain rhetoric catalogue directory.");
const PASSAGE_BOOKS = process.env.JOLLIMO_BOOKS || "C:/Users/south/Documents/40 Tooling/4 Websites/Passage Reading/books";
const APPLY = process.argv.includes("--apply");
const checkedAt = "2026-12-19T07:30:00.000Z";
const rights = "Public domain in the US and China (strict screen)";

// Six existing rhetoric entries are already in Jollimo under Jollimo's canonical slugs.
// The titles differ only by subtitle/parenthetical wording.
const ALREADY_PRESENT = {
  "fitzgerald-great-gatsby": "gatsby",
  "shakespeare-macbeth": "macbeth",
  "swift-modest-proposal": "modest-proposal",
  "wilde-importance-being-earnest": "importance-of-being-earnest",
  "woolf-room-of-ones-own": "room-of-one-s-own",
  "poe-the-raven": "poem-edgar-allan-poe-the-raven",
};

// New authors from the rhetoric shelf. Existing authors (Emerson, Whitman,
// Shelley, Shakespeare, Fitzgerald, Swift, Wilde, Woolf) already have metadata.
const AUTHOR_BOXES = {
  "Sojourner Truth": "north-america",
  "Henry David Thoreau": "north-america",
  "Frederick Douglass": "north-america",
  "William Makepeace Thackeray": "england",
  "Frances E. Willard": "north-america",
  "Benjamin Franklin": "north-america",
  "Florence Kelley": "north-america",
  "John Adams and Abigail Adams": "north-america",
  "Mary Wollstonecraft": "england",
  "Elizabeth Cady Stanton": "north-america",
  "Thomas Robert Malthus": "england",
  "Thomas Paine": "north-america",
  "Second Continental Congress (Thomas Jefferson, principal drafter)": "north-america",
  "Immanuel Kant": "world",
  "T. H. Huxley": "england",
  "William James": "north-america",
  "Mark Twain": "north-america",
  "Jonathan Edwards": "north-america",
  "Queen Elizabeth I": "england",
  "Thomas Hobbes": "england",
  "Abraham Lincoln": "north-america",
  "Niccolo Machiavelli": "world",
  "Plato": "world",
  "Zora Neale Hurston": "north-america",
  "Patrick Henry": "north-america",
  "Susan B. Anthony": "north-america",
  "Alexis de Tocqueville": "world",
  "J. Hector St. John de Crèvecoeur": "north-america",
  "Emmeline Pankhurst": "england",
  "W. E. B. Du Bois": "north-america",
  "Booker T. Washington": "north-america",
  "Ida B. Wells-Barnett": "north-america",
  "Anna Julia Cooper": "north-america",
  "Jane Addams": "north-america",
  "Thorstein Veblen": "north-america",
  "Jacob A. Riis": "north-america",
  "Ida M. Tarbell": "north-america",
  "Lincoln Steffens": "north-america",
  "Upton Sinclair": "north-america",
  "William Graham Sumner": "north-america",
};

function parseCsv(source) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (char !== "\r") cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const header = rows.shift().map((key) => key.replace(/^\ufeff/, "").trim());
  return rows.filter((values) => values.some(Boolean)).map((values) => Object.fromEntries(header.map((key, index) => [key, values[index] ?? ""])));
}

function wordsOf(text) { return (String(text).trim().match(/\S+/g) || []).length; }

function blocksFor(text, genre) {
  const source = String(text).replace(/\r/g, "").trim();
  const blankSplit = source.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  const rawBlocks = blankSplit.length > 1 && genre === "prose" ? blankSplit : blankSplit;
  const blocks = rawBlocks.map((block) => ({
    kind: genre === "poetry" || genre === "play" ? "stanza" : "paragraph",
    lines: block.split("\n").map((line) => line.trim()).filter(Boolean),
  }));
  // Several speech transcriptions in the rhetoric catalogue have one paragraph
  // per single newline and no blank lines. Preserve those breaks rather than
  // collapsing the whole speech into one paragraph.
  if (genre === "prose" && blocks.length === 1 && source.includes("\n")) {
    return source.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => ({ kind: "paragraph", lines: [line] }));
  }
  return blocks;
}

function genreFor(form) {
  if (/\bpoem\b/i.test(form)) return "poetry";
  if (/\bplay\b/i.test(form)) return "play";
  return "prose";
}

function yearValue(raw) {
  const value = String(raw || "").trim();
  return /^\d{4}$/.test(value) ? Number(value) : value || null;
}

const csv = fs.readFileSync(path.join(CAT_ROOT, "catalogue.csv"), "utf8");
const rows = parseCsv(csv);
const existingBySlug = new Map(CATALOGUE.map((work) => [work.slug, work]));
const skipped = [];
const fresh = [];

for (const row of rows) {
  const canonicalSlug = ALREADY_PRESENT[row.id];
  if (canonicalSlug) {
    if (!existingBySlug.has(canonicalSlug)) throw new Error(`rhetoric duplicate target missing from CATALOGUE: ${row.id} -> ${canonicalSlug}`);
    skipped.push({ catalogueId: row.id, slug: canonicalSlug, title: row.title, author: row.author, reason: "already in Jollimo under canonical slug" });
    continue;
  }
  if (existingBySlug.has(row.id)) {
    skipped.push({ catalogueId: row.id, slug: row.id, title: row.title, author: row.author, reason: "already onboarded" });
    continue;
  }
  const textFile = path.join(CAT_ROOT, row.text_file);
  const rawBytes = fs.readFileSync(textFile);
  const actualHash = crypto.createHash("sha256").update(rawBytes).digest("hex");
  if (actualHash !== row.text_sha256) throw new Error(`rhetoric text hash mismatch for ${row.id}`);
  if (!AUTHOR_META[row.author] && !AUTHOR_BOXES[row.author.replace("Niccolò Machiavelli", "Niccolo Machiavelli")]) throw new Error(`No author box mapping for ${row.author}`);
  fresh.push({ ...row, text: rawBytes.toString("utf8").replace(/\r/g, "") });
}

if (!fresh.length) {
  console.log(JSON.stringify({ status: "up to date", catalogueWorks: CATALOGUE.length, alreadyPresent: skipped.length, added: 0 }, null, 2));
  process.exit(0);
}

const newBooks = fresh.map((row) => {
  const genre = genreFor(row.form);
  const author = row.author.replace("Niccolò Machiavelli", "Niccolo Machiavelli");
  const text = row.text;
  const blocks = blocksFor(text, genre);
  const words = wordsOf(text);
  const lines = text.split("\n").filter((line) => line.trim()).length;
  const unit = { index: 1, title: row.title, text, blocks, words, lines };
  const book = {
    slug: row.id,
    title: row.title,
    author,
    year: yearValue(row.year),
    genre,
    section: genre === "poetry" ? "Poetry" : genre === "play" ? "Plays" : "Prose",
    lazyWords: false,
    source: `Public-domain rhetoric catalogue · ${row.source_url || row.source_key} · ${row.extraction || row.text_file}`,
    units: [unit],
    catalogue_status: "public",
    rights,
    collection: "Rhetoric",
  };
  return { row, book, genre, words, lines };
});

const newCatalogueEntries = newBooks.map(({ book }) => ({
  slug: book.slug,
  title: book.title,
  author: book.author,
  genre: book.genre,
  units: [{ index: 1, title: book.units[0].title, words: book.units[0].words }],
}));

const plan = {
  source: "machine-local public-domain rhetoric catalogue",
  sourceRows: rows.length,
  alreadyPresent: skipped,
  added: newBooks.map(({ row, book }) => ({
    catalogueId: row.id, slug: book.slug, title: book.title, author: book.author, year: book.year, form: row.form,
    genre: book.genre, words: book.units[0].words, sha256: row.text_sha256, sourceKey: row.source_key,
    sourceUrl: row.source_url, use_tags: row.use_tags,
  })),
  totals: { works: newBooks.length, units: newBooks.length, words: newBooks.reduce((sum, entry) => sum + entry.words, 0) },
};

if (!APPLY) {
  console.log(JSON.stringify(plan, null, 2));
  process.exit(0);
}

const booksPath = path.join(ROOT, "rebuild-src/src/data/books.json");
const books = JSON.parse(fs.readFileSync(booksPath, "utf8"));
if (books.some((book) => newBooks.some(({ book: freshBook }) => freshBook.slug === book.slug))) throw new Error("books.json already contains an rhetoric target slug");
books.push(...newBooks.map(({ book }) => book));
fs.writeFileSync(booksPath, JSON.stringify(books, null, 2), "utf8");

const cataloguePath = path.join(ROOT, "lib/catalogue.mjs");
const catalogueSource = fs.readFileSync(cataloguePath, "utf8");
const marker = "\n];\n";
const catalogueEnd = catalogueSource.lastIndexOf(marker);
if (catalogueEnd < 0) throw new Error("Could not find end of CATALOGUE array");
const catalogueInsert = newCatalogueEntries.map((entry) => "  " + JSON.stringify(entry, null, 2).split("\n").join("\n  ")).join(",\n");
fs.writeFileSync(cataloguePath, catalogueSource.slice(0, catalogueEnd) + ",\n" + catalogueInsert + catalogueSource.slice(catalogueEnd), "utf8");

const nextAuthors = { ...AUTHOR_META };
for (const { book } of newBooks) {
  if (nextAuthors[book.author]) continue;
  const box = AUTHOR_BOXES[book.author];
  if (!box) throw new Error(`Missing author box: ${book.author}`);
  const firstYear = Math.min(...newBooks.filter(({ book: other }) => other.author === book.author && /^\d{4}$/.test(String(other.year))).map(({ book: other }) => Number(other.year)));
  nextAuthors[book.author] = {
    box, born: null, died: null,
    firstPublic: Number.isFinite(firstYear) ? firstYear : null,
    source: "public-domain rhetoric catalogue (US and China strict screen), 19 Dec 2026",
    confidence: "verified",
  };
}

const nextDates = { ...WORK_DATES };
for (const { row, book } of newBooks) {
  const yearMatch = String(row.year || "").match(/(\d{4})/);
  nextDates[book.slug] = yearMatch
    ? { year: Number(yearMatch[1]), kind: "first-publication", confidence: "probable", sources: row.source_url ? [row.source_url] : [], checkedAt }
    : { year: null, kind: "first-publication", confidence: "unknown", sources: [], checkedAt };
}
fs.writeFileSync(path.join(ROOT, "lib/catalogue-meta.mjs"), `// Catalogue authority metadata.\nexport const AUTHOR_META = ${JSON.stringify(nextAuthors, null, 2)};\n\nexport const WORK_DATES = ${JSON.stringify(nextDates, null, 2)};\n`, "utf8");

for (const { row, book } of newBooks) {
  const destination = path.join(PASSAGE_BOOKS, book.slug);
  if (fs.existsSync(destination)) throw new Error(`Passage Reading target already exists: ${destination}`);
  fs.mkdirSync(destination, { recursive: true });
  const sourceBook = {
    slug: book.slug,
    title: book.title,
    author: book.author,
    year: book.year,
    genre: book.genre,
    source: book.source,
    addition: true,
    registerId: row.id,
    certified: {
      sha256: row.text_sha256,
      units: 1,
      words: book.units[0].words,
      edition: row.first_publication,
      sourceUrl: row.source_url,
      retrieved: "2026-12-19",
    },
    words: book.units[0].words,
    bytes: Buffer.byteLength(row.text),
    canonical: row.text_sha256,
    units: [{ title: book.units[0].title, text: book.units[0].text, words: book.units[0].words, lines: book.units[0].lines }],
  };
  fs.writeFileSync(path.join(destination, "units.json"), JSON.stringify(sourceBook, null, 2) + "\n", "utf8");
}

fs.mkdirSync(path.join(ROOT, "docs"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "docs/rhetoric-catalogue-onboarding.json"), JSON.stringify(plan, null, 2) + "\n", "utf8");
const md = [
  "# rhetoric catalogue onboarding",
  "",
  "Imported from the machine-local **public-domain rhetoric catalogue** (built 19 December 2026).",
  "All 39 entries are public domain in both the United States and China under that catalogue's strict screen.",
  "",
  `**Added: ${newBooks.length} works · ${newBooks.length} units · ${newBooks.reduce((sum, entry) => sum + entry.words, 0).toLocaleString("en-US")} words**`,
  "",
  "## Already present — skipped",
  "",
  "| Catalogue title | Existing Jollimo slug |",
  "|---|---|",
  ...skipped.map((item) => `| ${item.title.replaceAll("|", "\\|")} | ${item.slug} |`),
  "",
  "## Added",
  "",
  "| New slug | Title | Author | Words |",
  "|---|---|---|---:|",
  ...plan.added.map((item) => `| ${item.slug} | ${item.title.replaceAll("|", "\\|")} | ${item.author} | ${item.words.toLocaleString("en-US")} |`),
  "",
  "Every added work carries `rights: Public domain in the US and China (strict screen)` and `collection: rhetoric`.",
  "Each text hash was verified against the rhetoric catalogue's `text_sha256` before writing.",
  "The machine-readable plan, source keys, hashes and teacher evidence are in [`rhetoric-catalogue-onboarding.json`](rhetoric-catalogue-onboarding.json).",
  "",
].join("\n");
fs.writeFileSync(path.join(ROOT, "docs/rhetoric-catalogue-onboarding.md"), md, "utf8");
console.log(JSON.stringify({ applied: true, added: newBooks.length, skipped: skipped.length, totals: plan.totals, catalogueWorks: CATALOGUE.length + newBooks.length }, null, 2));
