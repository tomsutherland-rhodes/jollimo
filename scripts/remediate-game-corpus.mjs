#!/usr/bin/env node
// Mechanical, reviewable text fixes for the Reading Boost rollout.
// Run without --apply for a dry run. Nothing is written without --apply.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../lib/catalogue.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BOOKS_PATH = resolve(ROOT, "rebuild-src/src/data/books.json");
const CATALOGUE_PATH = resolve(ROOT, "lib/catalogue.mjs");
const REPORT_PATH = resolve(ROOT, "docs/reading-boost/remediation-pass-1.json");
const apply = process.argv.includes("--apply");
const raw = readFileSync(BOOKS_PATH, "utf8");
const books = JSON.parse(raw);
const catalogueSlugs = new Set(CATALOGUE.map((book) => book.slug));
const sha = (value) => createHash("sha256").update(value).digest("hex");
const wordsOf = (text) => String(text || "").trim().split(/\s+/).filter(Boolean).length;
const blocksOf = (text, genre) => String(text || "").replace(/\r/g, "").split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean).map((block) => ({
  kind: genre === "poetry" || genre === "play" ? "stanza" : "paragraph",
  lines: block.split("\n").map((line) => line.trim()).filter(Boolean),
}));

const stats = {
  applied: apply,
  beforeSha256: sha(raw),
  unitsNormalized: 0,
  navigationUnitsCleaned: 0,
  navigationLinesRemoved: 0,
  navigationCharactersRemoved: 0,
  entityUnitsFixed: 0,
  wordCountsChanged: 0,
  wordsBefore: 0,
  wordsAfter: 0,
  archiveRecords: [],
};

function navLine(line) {
  return /^(?:Shakespeare homepage|\|.*|Next scene|Previous scene)$/i.test(line.trim());
}

function stripShakespeareNavigation(text) {
  if (!/^Shakespeare homepage\s*$/im.test(text)) return { text, changed: false };
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const firstHome = lines.findIndex((line) => /^Shakespeare homepage\s*$/i.test(line.trim()));
  let start = firstHome;
  while (start < lines.length && (navLine(lines[start]) || lines[start].trim() === "")) start += 1;
  const body = lines.slice(start);
  while (body.length && (navLine(body[body.length - 1]) || body[body.length - 1].trim() === "")) body.pop();
  const cleaned = body.join("\n");
  return { text: cleaned, changed: cleaned !== text };
}

function normalizeText(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let changed = false;
  const cleaned = lines.map((line) => {
    const leading = /^[ \t]*/.exec(line)[0];
    const before = line.slice(leading.length);
    const after = before.replace(/[ \t]+/g, " ").replace(/[ \t]+([?!,.;:])/g, "$1").replace(/[ \t]+$/g, "");
    if (after !== before) changed = true;
    return leading + after;
  }).join("\n");
  return { text: cleaned, changed };
}

for (const book of books) {
  if (book.slug === "animal-farm" && book.catalogue_status === "public") {
    book.catalogue_status = "archive";
    stats.archiveRecords.push(book.slug);
  }
  if (!catalogueSlugs.has(book.slug)) continue;
  for (const unit of book.units || []) {
    const before = String(unit.text || "");
    const stripped = stripShakespeareNavigation(before);
    if (stripped.changed) {
      stats.navigationUnitsCleaned += 1;
      stats.navigationLinesRemoved += before.split(/\r?\n/).length - stripped.text.split(/\r?\n/).length;
      stats.navigationCharactersRemoved += before.length - stripped.text.length;
    }
    const normalized = normalizeText(stripped.text);
    let text = normalized.text;
    if (text.includes("&amp;")) {
      text = text.replace(/&amp;/g, "&");
      stats.entityUnitsFixed += 1;
    }
    if (text !== before) stats.unitsNormalized += 1;
    unit.text = text;
    const beforeWords = Number(unit.words || 0);
    const afterWords = wordsOf(text);
    stats.wordsBefore += beforeWords;
    stats.wordsAfter += afterWords;
    if (beforeWords !== afterWords) stats.wordCountsChanged += 1;
    unit.words = afterWords;
    unit.blocks = blocksOf(text, book.genre);
    unit.lines = text.split(/\n/).length;
  }
}

const afterRaw = JSON.stringify(books);
stats.afterSha256 = sha(afterRaw);
stats.totalWordsAfter = stats.wordsAfter;
stats.deltaWords = stats.wordsAfter - stats.wordsBefore;
stats.unitsTouched = stats.unitsNormalized;
stats.canonicalBooks = CATALOGUE.length;
stats.reportPath = relative(ROOT, REPORT_PATH);

if (apply) {
  const updatedCatalogue = CATALOGUE.map((work) => {
    const source = books.find((book) => book.slug === work.slug);
    if (!source) return work;
    const byIndex = new Map((source.units || []).map((unit) => [Number(unit.index), unit]));
    return {
      ...work,
      units: (work.units || []).map((unit) => {
        const updated = byIndex.get(Number(unit.index));
        return updated ? { ...unit, words: updated.words } : unit;
      }),
    };
  });
  const catalogueText = `// GENERATED catalogue — one public catalogue, deduplicated by (title, author).\nexport const CATALOGUE = ${JSON.stringify(updatedCatalogue, null, 2)};\n`;
  writeFileSync(BOOKS_PATH, afterRaw);
  writeFileSync(CATALOGUE_PATH, catalogueText);
  writeFileSync(REPORT_PATH, JSON.stringify(stats, null, 2) + "\n");
}

console.log(JSON.stringify(stats, null, 2));
