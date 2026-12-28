#!/usr/bin/env node
// Incrementally onboard the Andrew Marvell poetry catalogue into Jollimo.
//
// Source pack: docs/marvell-catalogue-source.json (the AllPoetry checklist, the
// canonical catalogue title/slug for every distinct work, clean public-domain
// texts, source URLs, editions and SHA-256 hashes).
//
// Dry-run by default; pass --apply to write. Set JOLLIMO_BOOKS to the corpus
// books directory (defaults to the machine-local Passage Reading/books).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { AUTHOR_META, WORK_DATES } from "../lib/catalogue-meta.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(ROOT, "docs", "marvell-catalogue-source.json");
const BOOKS_DIR = process.env.JOLLIMO_BOOKS || "C:/Users/south/Documents/40 Tooling/4 Websites/Passage Reading/books";
const BOOKS_JSON = path.join(ROOT, "rebuild-src", "src", "data", "books.json");
const CAT_PATH = path.join(ROOT, "lib", "catalogue.mjs");
const META_PATH = path.join(ROOT, "lib", "catalogue-meta.mjs");
const APPLY = process.argv.includes("--apply");
const checkedAt = "2026-12-28T00:00:00.000Z";

const source = JSON.parse(fs.readFileSync(SOURCE, "utf8"));
if (source.author !== "Andrew Marvell") throw new Error("source pack is not for Andrew Marvell");
const existingSlugs = new Set(CATALOGUE.map((work) => work.slug));
const norm = (value) => String(value || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();

const existing = source.works.filter((work) => work.kind === "existing");
const fresh = source.works.filter((work) => work.kind === "new");

// Validate the source pack before touching anything.
for (const work of existing) {
  const found = CATALOGUE.find((entry) => entry.slug === work.slug);
  if (!found) throw new Error(`existing Marvell work missing from CATALOGUE: ${work.slug}`);
  if (found.author !== "Andrew Marvell") throw new Error(`existing work has unexpected author: ${found.author}`);
}
const seenSlugs = new Set();
for (const work of fresh) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(work.slug)) throw new Error(`bad slug: ${work.slug}`);
  if (seenSlugs.has(work.slug)) throw new Error(`duplicate slug in source: ${work.slug}`);
  if (existingSlugs.has(work.slug)) throw new Error(`slug already in CATALOGUE: ${work.slug}`);
  if (CATALOGUE.some((entry) => entry.author === "Andrew Marvell" && norm(entry.title) === norm(work.title))) {
    throw new Error(`duplicate (title, author) in CATALOGUE: ${work.title}`);
  }
  const textHash = crypto.createHash("sha256").update(work.text).digest("hex");
  if (textHash !== work.sha256) throw new Error(`text hash mismatch for ${work.slug}`);
  if (!Array.isArray(work.blocks) || !work.blocks.length) throw new Error(`no blocks for ${work.slug}`);
  if (work.blocks.some((block) => block.kind !== "stanza" || !Array.isArray(block.lines) || !block.lines.length)) {
    throw new Error(`bad blocks for ${work.slug}`);
  }
  const flatLines = work.blocks.flatMap((block) => block.lines);
  if (flatLines.filter(Boolean).length !== work.lines) throw new Error(`line count mismatch for ${work.slug}`);
  const words = (work.text.trim().match(/\S+/g) || []).length;
  if (words !== work.words) throw new Error(`word count mismatch for ${work.slug}`);
  seenSlugs.add(work.slug);
}
const checklistCounts = source.allpoetryChecklist.reduce((acc, row) => { acc[row.outcome] = (acc[row.outcome] || 0) + 1; return acc; }, {});
const mappedSlugs = new Set(source.allpoetryChecklist.filter((row) => row.outcome === "catalogue").map((row) => row.slug));
const unmapped = source.works.filter((work) => !mappedSlugs.has(work.slug));
if (unmapped.length) throw new Error(`works not accounted for in AllPoetry checklist: ${unmapped.map((w) => w.title).join(", ")}`);

function sourceLine(work) {
  return `Andrew Marvell · ${work.edition} · ${work.sourceUrl}`;
}
function bookEntry(work) {
  return {
    slug: work.slug,
    title: work.title,
    author: work.author,
    year: work.year,
    genre: "poetry",
    section: "Poetry",
    lazyWords: false,
    source: sourceLine(work),
    units: [{ index: 1, title: work.title, text: work.text, blocks: work.blocks, words: work.words, lines: work.lines }],
    catalogue_status: "public",
    rights: work.rights,
  };
}
function catalogueEntry(work) {
  return {
    slug: work.slug,
    title: work.title,
    author: work.author,
    genre: "poetry",
    units: [{ index: 1, title: work.title, words: work.words }],
  };
}
function corpusFile(work) {
  return {
    slug: work.slug,
    title: work.title,
    author: work.author,
    year: work.year,
    genre: "poetry",
    source: sourceLine(work),
    addition: true,
    rights: work.rights,
    edition: work.edition,
    sourceUrl: work.sourceUrl,
    sourceTitle: work.sourceTitle,
    sourceType: work.sourceType,
    retrieved: work.retrieved,
    notes: work.notes || "",
    words: work.words,
    bytes: work.bytes,
    canonical: work.sha256,
    units: [{ title: work.title, text: work.text, words: work.words, lines: work.lines, usOnly: false }],
  };
}

const plan = fresh.map((work) => ({ slug: work.slug, title: work.title, year: work.year, lines: work.lines, words: work.words, sha256: work.sha256, source: work.sourceUrl }));
console.log(JSON.stringify({
  mode: APPLY ? "apply" : "dry-run",
  existing: existing.map((w) => ({ slug: w.slug, title: w.title })),
  alreadyPresent: existing.length,
  toAdd: fresh.length,
  catalogueBefore: CATALOGUE.length,
  catalogueAfter: CATALOGUE.length + fresh.length,
  allpoetryChecklistRows: source.allpoetryChecklist.length,
  allpoetryOutcomes: checklistCounts,
  worksTotalAfter: source.works.length,
  excludedAllPoetryEntries: source.excludedAllPoetryEntries,
}, null, 2));

if (!APPLY) {
  console.log("\nDry run only. Re-run with --apply to write the corpus, catalogue, metadata and reports.");
  process.exit(0);
}

// --- backups of the small tracked surfaces ---
const backupDir = path.join(ROOT, "migrations", "marvell");
fs.mkdirSync(backupDir, { recursive: true });
fs.copyFileSync(CAT_PATH, path.join(backupDir, "catalogue.mjs.before"));
fs.copyFileSync(META_PATH, path.join(backupDir, "catalogue-meta.mjs.before"));
if (fs.existsSync(BOOKS_JSON)) {
  const booksBackup = path.join("C:/Users/south/Documents/40 Tooling/4 Websites/Passage Reading/.backups", `books.json.before-marvell-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.mkdirSync(path.dirname(booksBackup), { recursive: true });
  fs.copyFileSync(BOOKS_JSON, booksBackup);
  console.log("backup of books.json:", booksBackup);
}

// --- corpus book folders ---
for (const work of fresh) {
  const destination = path.join(BOOKS_DIR, work.slug);
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(path.join(destination, "units.json"), JSON.stringify(corpusFile(work), null, 2) + "\n", "utf8");
}
console.log(`wrote ${fresh.length} corpus books under ${BOOKS_DIR}`);

// --- books.json ---
const books = JSON.parse(fs.readFileSync(BOOKS_JSON, "utf8"));
const booksBySlug = new Set(books.map((book) => book.slug));
for (const work of fresh) {
  if (booksBySlug.has(work.slug)) throw new Error(`books.json already contains ${work.slug}; refusing a partial apply`);
}
books.push(...fresh.map(bookEntry));
fs.writeFileSync(BOOKS_JSON, JSON.stringify(books, null, 2), "utf8");
console.log(`books.json: ${books.length} books`);

// --- catalogue.mjs: append entries before the closing array bracket ---
const catalogueSource = fs.readFileSync(CAT_PATH, "utf8");
const marker = "\n];\n";
const catalogueEnd = catalogueSource.lastIndexOf(marker);
if (catalogueEnd < 0) throw new Error("could not find the end of CATALOGUE");
const catalogueInsert = fresh.map((work) => {
  const entry = catalogueEntry(work);
  return "  " + JSON.stringify(entry, null, 2).split("\n").join("\n  ");
}).join(",\n");
fs.writeFileSync(CAT_PATH, catalogueSource.slice(0, catalogueEnd) + ",\n" + catalogueInsert + catalogueSource.slice(catalogueEnd), "utf8");
console.log(`catalogue.mjs: +${fresh.length} works`);

// --- catalogue-meta.mjs: work dates for every added slug ---
const nextDates = { ...WORK_DATES };
for (const work of fresh) {
  const confidence = work.sourceType === "wikisource-1681" ? "verified" : "probable";
  nextDates[work.slug] = {
    year: work.year ?? null,
    kind: "first-publication",
    confidence,
    sources: [work.sourceUrl],
    checkedAt,
  };
}
fs.writeFileSync(META_PATH, `// Catalogue authority metadata.\nexport const AUTHOR_META = ${JSON.stringify(AUTHOR_META, null, 2)};\n\nexport const WORK_DATES = ${JSON.stringify(nextDates, null, 2)};\n`, "utf8");
console.log(`catalogue-meta.mjs: +${fresh.length} work dates`);

// --- reports ---
const report = {
  generatedAt: new Date().toISOString(),
  author: "Andrew Marvell",
  action: "onboard Marvell catalogue",
  sourcePack: "docs/marvell-catalogue-source.json",
  corpus: BOOKS_DIR,
  counts: {
    worksBefore: CATALOGUE.length,
    worksAdded: fresh.length,
    worksAfter: CATALOGUE.length + fresh.length,
    marvellWorksTotal: source.works.length,
    allpoetryChecklistRows: source.allpoetryChecklist.length,
    allpoetryOutcomes: checklistCounts,
  },
  added: fresh.map((work) => ({
    slug: work.slug, title: work.title, year: work.year, lines: work.lines, words: work.words,
    sha256: work.sha256, bytes: work.bytes, sourceUrl: work.sourceUrl, sourceTitle: work.sourceTitle,
    sourceType: work.sourceType, edition: work.edition, notes: work.notes || "",
  })),
  existingWorks: existing.map((work) => ({ slug: work.slug, title: work.title, note: "already in the catalogue; left untouched" })),
  allpoetryChecklist: source.allpoetryChecklist,
  excludedAllPoetryEntries: source.excludedAllPoetryEntries,
};
fs.writeFileSync(path.join(ROOT, "docs", "marvell-catalogue-onboarding.json"), JSON.stringify(report, null, 2) + "\n", "utf8");

const md = [];
md.push("# Andrew Marvell catalogue onboarding", "");
md.push(`Generated ${report.generatedAt}. Source pack: \`docs/marvell-catalogue-source.json\`. Dry-run/apply script: \`scripts/onboard-marvell-catalogue.mjs\`.`, "");
md.push("## What was added", "");
md.push(`- **${fresh.length} new works** (plus the existing *To His Coy Mistress*, left untouched): **${source.works.length} distinct Andrew Marvell works** in the catalogue.`);
md.push(`- The ${source.allpoetryChecklist.length}-row AllPoetry author list was accounted for in full: ${checklistCounts.catalogue || 0} rows map to catalogue works, and ${checklistCounts.excluded || 0} are excerpts, variants or duplicate listings (listed below).`);
md.push("- Every added work is genre `poetry`, one unit, with the common reader fields (notes, annotations, class field, ESL, heartbeat, shelf card, search entry).", "");
md.push("## Sources", "");
md.push("- **1681 *Miscellaneous Poems***: proofread Wikisource transcription of the 1681 first edition (`Index:Miscellaneous Poems - Marvell (1681).djvu`), original spelling; first publication 1681.");
md.push("- **Later poems**: AllPoetry transcriptions of *Last Instructions to a Painter*, *Nostradamus's Prophecy*, *To His Noble Friend, Mr. Richard Lovelace, Upon His Poems*, and *To Christina, Queen of Sweden*; editions and attribution notes are in the source pack.", "");
md.push("## Excluded AllPoetry entries (not separate works)", "");
for (const entry of source.excludedAllPoetryEntries) md.push(`- **${entry.allpoetry}** — ${entry.reason}`);
md.push("", "## Added works", "", "| Work | Source | Lines | Words | SHA-256 |", "|---|---|---:|---:|---|");
for (const work of fresh) md.push(`| [${work.title}](/book/${work.slug}/1/) | ${work.sourceType === "wikisource-1681" ? "Miscellaneous Poems (1681), Wikisource" : "AllPoetry"} | ${work.lines} | ${work.words} | \`${work.sha256}\` |`);
md.push("", "## Existing work left untouched", "", `- [${existing[0].title}](/book/${existing[0].slug}/1/) — already in the catalogue (year 1681).`, "");
md.push("## Verification", "");
md.push("- Every added text was hash-checked against the source pack before writing.");
md.push("- `npm test`, `node scripts/audit-release.mjs`, `node scripts/build-reader.mjs --check` and a real-browser reader pass are the release gates for this onboarding.", "");
md.push("The machine-readable plan, full title checklist and per-work hashes are in [`marvell-catalogue-onboarding.json`](marvell-catalogue-onboarding.json); the source texts and provenance are in [`marvell-catalogue-source.json`](marvell-catalogue-source.json).", "");
fs.writeFileSync(path.join(ROOT, "docs", "marvell-catalogue-onboarding.md"), md.join("\n"), "utf8");
console.log("wrote docs/marvell-catalogue-onboarding.json and .md");
