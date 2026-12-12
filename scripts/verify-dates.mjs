// Verify first-publication candidates against Open Library.
//
// This is deliberately a report, not a bulk overwrite: a candidate year is
// only a suggestion until a catalogue record agrees with it. Output:
//   .data/date-verification.json
//
// Run with the local proxy if direct access is blocked:
//   NODE_USE_ENV_PROXY=1 HTTPS_PROXY=http://127.0.0.1:3213 node scripts/verify-dates.mjs

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../lib/catalogue.mjs";

const books = JSON.parse(readFileSync(new URL("../rebuild-src/src/data/books.json", import.meta.url), "utf8"));
const candidates = new Map(books.map((book) => [book.slug, Number(book.year) || null]));
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, ".data", "date-verification.json");
const previous = existsSync(output) ? JSON.parse(readFileSync(output, "utf8")).results || [] : [];

const normalize = (value) => String(value || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const surname = (name) => normalize(name).split(" ").filter(Boolean).at(-1) || "";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function lookup(book) {
  const url = new URL("https://openlibrary.org/search.json");
  url.searchParams.set("title", book.title);
  if (book.author !== "Anonymous") url.searchParams.set("author", book.author);
  url.searchParams.set("limit", "10");
  url.searchParams.set("fields", "key,title,author_name,first_publish_year,edition_count");
  const response = await fetch(url, { headers: { "user-agent": "Jollimo date verification (non-commercial)" } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  const body = await response.json();
  const authorSurname = surname(book.author);
  return (body.docs || []).filter((doc) => {
    if (book.author === "Anonymous") return true;
    return (doc.author_name || []).some((name) => surname(name) === authorSurname);
  });
}

const results = [...previous];
const seen = new Set(results.map((row) => row.slug));
let done = 0;
for (const book of CATALOGUE) {
  if (seen.has(book.slug)) continue;
  const candidate = candidates.get(book.slug) || null;
  try {
    const docs = await lookup(book);
    const years = [...new Set(docs.map((doc) => Number(doc.first_publish_year)).filter((year) => Number.isFinite(year) && year > 0))].sort((a, b) => a - b);
    const source = docs.find((doc) => Number(doc.first_publish_year) === years[0])?.key || null;
    let confidence = "undated";
    let year = null;
    if (years.length) {
      if (candidate && years.includes(candidate)) {
        year = candidate;
        confidence = "verified";
      } else if (candidate && !years.includes(candidate)) {
        year = null;
        confidence = "disputed";
      } else {
        year = years[0];
        confidence = "probable";
      }
    }
    results.push({ slug: book.slug, title: book.title, author: book.author, candidate, year, confidence, openLibraryYears: years, source: source ? `https://openlibrary.org${source}` : null });
  } catch (error) {
    results.push({ slug: book.slug, title: book.title, author: book.author, candidate, year: null, confidence: "error", error: String(error), openLibraryYears: [], source: null });
  }
  done += 1;
  if (done % 25 === 0) process.stderr.write(`verified ${done}/${CATALOGUE.length}\n`);
  if (done % 25 === 0) { mkdirSync(dirname(output), { recursive: true }); writeFileSync(output, JSON.stringify({ checkedAt: new Date().toISOString(), summary: results.reduce((counts, row) => { counts[row.confidence] = (counts[row.confidence] || 0) + 1; return counts; }, {}), results }, null, 2)); }
  await sleep(40);
}

const summary = results.reduce((counts, row) => {
  counts[row.confidence] = (counts[row.confidence] || 0) + 1;
  return counts;
}, {});
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify({ checkedAt: new Date().toISOString(), summary, results }, null, 2));
console.log(JSON.stringify(summary));
