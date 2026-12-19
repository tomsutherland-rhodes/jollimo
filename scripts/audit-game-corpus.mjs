#!/usr/bin/env node
// Read-only text-integrity baseline for the Reading Boost rollout.
// This reports candidates for review; it never edits the corpus.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../lib/catalogue.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BOOKS_PATH = resolve(ROOT, "rebuild-src/src/data/books.json");
const REPORT_PATH = resolve(ROOT, "docs/reading-boost/corpus-baseline.json");
const TRIAGE_PATH = resolve(ROOT, "docs/reading-boost/triage-ledger.json");
const RIGHTS_REVIEW_PATH = resolve(ROOT, "docs/reading-boost/rights-review.json");
const raw = readFileSync(BOOKS_PATH);
const books = JSON.parse(raw.toString("utf8"));
const bySlug = new Map(books.map((book) => [book.slug, book]));
const catalogueSlugs = new Set(CATALOGUE.map((book) => book.slug));
const flags = [];

const hash = (value) => createHash("sha256").update(value).digest("hex");
const wordsOf = (text) => String(text || "").trim().split(/\s+/).filter(Boolean).length;
const count = (items) => {
  const result = {};
  for (const item of items) result[item] = (result[item] || 0) + 1;
  return result;
};
const add = (book, unit, id, severity, detail = "") => flags.push({
  slug: book.slug,
  unit: unit?.index ?? null,
  unitTitle: unit?.title ?? null,
  id,
  severity,
  detail,
});

let triage = new Map();
let triageApplied = false;
let rightsReview = null;
let reviewedRights = new Map();
try {
  const ledger = JSON.parse(readFileSync(TRIAGE_PATH, "utf8"));
  if (ledger.snapshotSha256 === hash(raw)) {
    triage = new Map((ledger.decisions || []).map((decision) => [`${decision.slug}|${decision.unit ?? ""}|${decision.flag}`, decision]));
    triageApplied = true;
  }
} catch {}

try {
  rightsReview = JSON.parse(readFileSync(RIGHTS_REVIEW_PATH, "utf8"));
  reviewedRights = new Map(Object.entries(rightsReview.decisions || {}).map(([slug, decision]) => [slug, typeof decision === "string" ? decision : decision.status]).filter(([, status]) => status));
} catch {}

const publicRecords = books.filter((book) => book.catalogue_status === "public");
const archiveRecords = books.filter((book) => String(book.catalogue_status || "").startsWith("archive"));
const publicNotInCatalogue = publicRecords.filter((book) => !catalogueSlugs.has(book.slug)).map((book) => book.slug);
const catalogueNotPublic = CATALOGUE.filter((book) => !publicRecords.some((row) => row.slug === book.slug)).map((book) => book.slug);

for (const book of publicRecords) {
  if (!catalogueSlugs.has(book.slug)) add(book, null, "public-record-not-in-catalogue", "blocker", "not in the published CATALOGUE");
}
for (const slug of catalogueNotPublic) add({ slug }, null, "catalogue-record-not-public", "blocker");

let units = 0;
let words = 0;
const normalizedUnits = new Map();
const genre = {};
const rights = {};
const unitSizes = [];

for (const work of CATALOGUE) {
  const book = bySlug.get(work.slug);
  if (!book) {
    add({ slug: work.slug }, null, "missing-corpus-record", "blocker");
    continue;
  }
  const bookWords = (book.units || []).reduce((sum, unit) => sum + Number(unit.words || 0), 0);
  const bucket = genre[book.genre] ||= { works: 0, units: 0, words: 0 };
  bucket.works += 1;
  bucket.units += book.units?.length || 0;
  bucket.words += bookWords;
  if (!book.title || !book.author) add(book, null, "missing-metadata", "blocker");
  if (!book.source) add(book, null, "missing-source", "blocker");
  const effectiveRights = reviewedRights.get(book.slug) || book.rights;
  if (!effectiveRights || /^unknown$/i.test(String(effectiveRights))) add(book, null, "rights-unknown", "rights", "not cleared for a new public adaptation until reviewed");
  rights[String(effectiveRights || "missing")] = (rights[String(effectiveRights || "missing")] || 0) + 1;

  const dataUnits = book.units || [];
  if (!dataUnits.length) add(book, null, "no-units", "blocker");
  const indexes = dataUnits.map((unit) => Number(unit.index));
  if (indexes.some((value, index) => value !== index + 1)) add(book, null, "non-sequential-unit-indexes", "blocker");
  const titles = dataUnits.map((unit) => String(unit.title || "").trim());
  if (titles.some((title) => !title)) add(book, null, "missing-unit-title", "blocker");
  if (new Set(titles).size !== titles.length) add(book, null, "duplicate-unit-title", "review", "two units in this work share a title");

  for (const unit of dataUnits) {
    units += 1;
    words += Number(unit.words || 0);
    const text = String(unit.text || "");
    const tokens = wordsOf(text);
    unitSizes.push({ slug: book.slug, unit: unit.index, title: unit.title, words: Number(unit.words || 0) });
    if (text.trim().length < 20) add(book, unit, "empty-or-near-empty-unit", "blocker");
    if (text.includes("\uFFFD")) add(book, unit, "replacement-character", "blocker");
    if (/(?:Ã.|Â.|â€|鈥|路)/.test(text)) add(book, unit, "mojibake-candidate", "blocker");
    if (/&(?:nbsp|amp|quot|#\d+);|<br\s*\/?>|<p[\s>]/i.test(text)) add(book, unit, "html-remnant", "blocker");
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) add(book, unit, "control-character", "blocker");
    if (book.catalogue_status !== "public" || unit.text == null) add(book, unit, "invalid-corpus-record", "blocker");
    if (/^Shakespeare homepage\s*$/m.test(text)) add(book, unit, "navigation-leak", "high");
    if (/^\*\*\*\s*(?:START|END) OF (?:THE|THIS) PROJECT GUTENBERG|^Project Gutenberg|^Produced by |^Transcriber['’]?s? note/im.test(text)) add(book, unit, "gutenberg-marker", "review");
    if (/[ \t]+[?!,.;:]/.test(text.split(/\r?\n/).map((line) => line.replace(/^[ \t]+/, "")).join("\n"))) add(book, unit, "space-before-punctuation", "review");
    if (/ {2,}/.test(text.split(/\r?\n/).map((line) => line.replace(/^[ \t]+/, "")).join("\n"))) add(book, unit, "multiple-spaces", "review");
    if (unit.words && Math.abs(tokens - Number(unit.words)) > Math.max(5, Number(unit.words) * 0.02)) add(book, unit, "word-count-mismatch", "review", `declared ${unit.words}; whitespace tokens ${tokens}`);
    if (Number(unit.words || 0) > 25000) add(book, unit, "oversized-unit", "high", `${unit.words} words — needs internal game sections`);
    if (book.genre !== "poetry" && Number(unit.words || 0) > 0 && Number(unit.words || 0) < 20) add(book, unit, "tiny-unit", "review");
    const firstLines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (firstLines.length > 1 && firstLines[0] === firstLines[1]) add(book, unit, "duplicate-first-line", "high");
    const normalized = text.replace(/\s+/g, " ").trim().toLowerCase();
    if (normalized.length >= 200) {
      if (normalizedUnits.has(normalized)) add(book, unit, "duplicate-unit-text", "blocker", `also ${normalizedUnits.get(normalized)}`);
      else normalizedUnits.set(normalized, `${book.slug}#${unit.index}`);
    }
  }
}

const rawIssueCounts = count(flags.map((flag) => flag.id));
const rawSeverityCounts = count(flags.map((flag) => flag.severity));
let triageMatches = 0;
for (const flag of flags) {
  const decision = triage.get(`${flag.slug}|${flag.unit ?? ""}|${flag.id}`);
  if (!decision) continue;
  triageMatches += 1;
  flag.triage = decision.status;
  flag.triageReason = decision.reason;
}
const activeFlags = flags.filter((flag) => flag.triage !== "not-an-error");
const issueCounts = count(activeFlags.map((flag) => flag.id));
const severityCounts = count(activeFlags.map((flag) => flag.severity));
const flaggedWorks = new Set(activeFlags.map((flag) => flag.slug));
const flaggedUnits = new Set(activeFlags.filter((flag) => flag.unit != null).map((flag) => `${flag.slug}#${flag.unit}`));
const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  snapshot: {
    path: relative(ROOT, BOOKS_PATH),
    sha256: hash(raw),
    catalogueWorks: CATALOGUE.length,
    catalogueUnits: units,
    catalogueWords: words,
  },
  sourceReconciliation: {
    booksJsonRecords: books.length,
    dataPublicRecords: publicRecords.length,
    archiveDuplicateRecords: archiveRecords.length,
    otherArchiveSlugs: archiveRecords.filter((book) => book.catalogue_status !== "archive_duplicate").map((book) => book.slug),
    publicNotInCatalogue,
    catalogueNotPublic,
    archiveSlugs: archiveRecords.map((book) => book.slug),
  },
  genre,
  rights,
  rightsReview: rightsReview ? {
    ledger: relative(ROOT, RIGHTS_REVIEW_PATH),
    reviewedAt: rightsReview.reviewedAt,
    clearedForUs: rightsReview.evidence?.clearedForUs ?? reviewedRights.size,
    clearedForSouthAfrica: rightsReview.evidence?.clearedForSouthAfrica ?? 0,
    reviewedCount: reviewedRights.size,
    basis: rightsReview.evidence || {},
    exceptions: rightsReview.exceptions || [],
  } : null,
  triage: {
    ledger: relative(ROOT, TRIAGE_PATH),
    snapshotMatches: triageApplied,
    matchedFlags: triageMatches,
    notAnError: flags.filter((flag) => flag.triage === "not-an-error").length,
    confirmed: flags.filter((flag) => flag.triage === "confirmed").length,
  },
  rawSeverityCounts,
  rawIssueCounts,
  severityCounts,
  issueCounts,
  flaggedWorks: flaggedWorks.size,
  flaggedUnits: flaggedUnits.size,
  oversizedUnits: unitSizes.filter((unit) => unit.words > 25000).sort((a, b) => b.words - a.words).slice(0, 20),
  flags,
};

mkdirSync(dirname(REPORT_PATH), { recursive: true });
writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({
  report: relative(ROOT, REPORT_PATH),
  snapshot: report.snapshot,
  rawSeverityCounts,
  severityCounts,
  issueCounts,
  flaggedWorks: report.flaggedWorks,
  flaggedUnits: report.flaggedUnits,
  publicNotInCatalogue,
  triage: report.triage,
  oversizedUnits: report.oversizedUnits.length,
}, null, 2));
