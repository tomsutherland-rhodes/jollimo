// Phase 2 backfill — make catalogue metadata explicit per docs/ONTOLOGY-V2.md.
//
// I7  rights:  every book carries an explicit rights string. "unknown" is a
//     valid, honest state (never infer "public domain" from absence).
// I20 status: every book carries an explicit catalogue_status.
//
// Idempotent: only fills missing values, never overwrites an existing one.
// Run after build-content + phase1-consolidate so the enrichment survives rebuilds.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BOOKS = fileURLToPath(new URL("../rebuild-src/src/data/books.json", import.meta.url));
const books = JSON.parse(readFileSync(BOOKS, "utf8"));

let status = 0;
let rights = 0;
for (const book of books) {
  if (!book.catalogue_status) { book.catalogue_status = "public"; status++; }
  if (!book.rights || !String(book.rights).trim()) { book.rights = "unknown"; rights++; }
}

writeFileSync(BOOKS, JSON.stringify(books, null, 2) + "\n", "utf8");
console.log(`backfilled: ${status} catalogue_status → "public", ${rights} rights → "unknown"`);
