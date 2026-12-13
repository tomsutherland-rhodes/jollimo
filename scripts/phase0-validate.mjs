// PHASE 0 — validate the sidecar mapping and frozen source.
//
// This performs no writes. It fails if a slug, unit title, source hash or
// referential link has drifted since Phase 0 was minted.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CATALOGUE } from "../lib/catalogue.mjs";

const ROOT = process.cwd();
const ids = JSON.parse(readFileSync(join(ROOT, "migrations", "phase0", "ids.json"), "utf8"));
const freeze = JSON.parse(readFileSync(join(ROOT, "migrations", "phase0", "freeze.json"), "utf8"));
const books = JSON.parse(readFileSync(join(ROOT, "rebuild-src", "src", "data", "books.json"), "utf8"));

const allowedUnitTitle = new Set((freeze.mismatches?.unit_title_mismatches || []).map((row) => `${row.slug}::${row.ordinal}`));
const allowedUnitWord = new Set((freeze.mismatches?.unit_word_mismatches || []).map((row) => `${row.slug}::${row.ordinal}`));
const recordedCount = new Set((freeze.mismatches?.unit_count_mismatches || []).map((row) => row.slug));
const publicationsById = new Map(ids.publications.map((row) => [row.id, row]));

const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};
const sha256File = (path) => createHash("sha256").update(readFileSync(join(ROOT, path))).digest("hex");
const sha256Value = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const ULID_RE = /^[0-9A-HJKMNP-TV-Z]{26}$/;

for (const [path, expected] of Object.entries(freeze.files)) {
  const actual = sha256File(path);
  check(actual === expected.sha256, `source hash drifted: ${path}`);
}

const works = new Map(ids.works.map((row) => [row.slug, row]));
const publications = new Map(ids.publications.map((row) => [row.slug, row]));
const units = new Map(ids.units.map((row) => [row.legacy_key, row]));
const unitById = new Map(ids.units.map((row) => [row.id, row]));
const agents = new Map(ids.agents.map((row) => [row.id, row]));

const allIds = [...ids.works, ...ids.agents, ...ids.expressions, ...ids.publications, ...ids.units].map((row) => row.id);
check(new Set(allIds).size === allIds.length, "duplicate ULID across entities");
for (const id of allIds) check(ULID_RE.test(id), `invalid ULID: ${id}`);

check(ids.counts.works === ids.works.length, "work count mismatch");
check(ids.counts.agents === ids.agents.length, "agent count mismatch");
check(ids.counts.expressions === ids.expressions.length, "expression count mismatch");
check(ids.counts.publications === ids.publications.length, "publication count mismatch");
check(ids.counts.units === ids.units.length, "unit count mismatch");
check(ids.counts.book_units === ids.units.filter((row) => row.source === "book").length, "book unit count mismatch");
check(ids.counts.pending_units === ids.units.filter((row) => row.pending_publication).length, "pending unit count mismatch");

for (const work of CATALOGUE) {
  const row = works.get(work.slug);
  check(Boolean(row), `catalogue work missing from sidecar: ${work.slug}`);
  if (row) {
    check(row.title === work.title, `work title drifted: ${work.slug}`);
    check(row.author === work.author, `work author drifted: ${work.slug}`);
    check(unitById.size > 0, "no units");
  }
  const book = books.find((row) => row.slug === work.slug);
  if (book && (work.units?.length || 0) !== (book.units?.length || 0)) {
    check(recordedCount.has(work.slug), `unit count mismatch not recorded: ${work.slug}`);
  }
  for (const [offset, unit] of (work.units || []).entries()) {
    const ordinal = Number(unit.index) || offset + 1;
    const key = `${work.slug}::${ordinal}`;
    const mapped = units.get(key);
    check(Boolean(mapped), `catalogue unit missing from sidecar: ${key}`);
    if (mapped) {
      check(mapped.title === unit.title || allowedUnitTitle.has(key), `catalogue unit title drifted: ${key}`);
      check(mapped.words === unit.words || allowedUnitWord.has(key), `catalogue unit word count drifted: ${key}`);
    }
  }
}

for (const book of books) {
  const publication = publications.get(book.slug);
  check(Boolean(publication), `book missing publication: ${book.slug}`);
  if (publication) {
    check(publication.title === book.title, `publication title drifted: ${book.slug}`);
    check(Boolean(works.get(book.slug)), `publication has no work: ${book.slug}`);
    check(publication.work_id === works.get(book.slug)?.id, `publication work link mismatch: ${book.slug}`);
  }
  for (const [offset, unit] of (book.units || []).entries()) {
    const ordinal = Number(unit.index) || offset + 1;
    const mapped = units.get(`${book.slug}::${ordinal}`);
    check(Boolean(mapped), `book unit missing from sidecar: ${book.slug}::${ordinal}`);
    if (mapped) {
      check(mapped.title === unit.title, `book unit title drifted: ${book.slug}::${ordinal}`);
      check(mapped.words === unit.words, `book unit word count drifted: ${book.slug}::${ordinal}`);
      check(mapped.publication_id === publication?.id, `book unit publication mismatch: ${book.slug}::${ordinal}`);
      check(mapped.work_id === works.get(book.slug)?.id, `book unit work mismatch: ${book.slug}::${ordinal}`);
    }
  }
}

for (const unit of ids.units) {
  check(Boolean(works.get(unit.legacy_key.split("::")[0])), `unit has no work: ${unit.legacy_key}`);
  if (unit.publication_id) {
    check([...publications.values()].some((row) => row.id === unit.publication_id), `unit publication missing: ${unit.legacy_key}`);
  } else {
    check(unit.pending_publication === true, `unit without publication is not marked pending: ${unit.legacy_key}`);
  }
}

for (const work of ids.works) {
  const expected = work.status === "public" ? "active" : work.status === "archive" ? "archive" : null;
  const publication = publications.get(work.slug);
  if (expected) check(Boolean(publication), `work status ${work.status} has no publication: ${work.slug}`);
  if (publication) check(publication.status === expected, `publication status mismatch: ${work.slug}`);
}

const recomputed = {
  work_slugs: sha256Value(ids.works.map((row) => row.slug)),
  work_titles: sha256Value(ids.works.map((row) => [row.slug, row.title])),
  unit_titles: sha256Value(ids.units.map((row) => [row.legacy_key, row.title])),
  unit_runtime_keys: sha256Value(ids.units.map((row) => row.legacy_runtime_key)),
  runtime_aliases: sha256Value(ids.units.map((row) => [row.legacy_key, row.runtime_aliases || []])),
  catalogue_units: sha256Value(CATALOGUE.map((work) => [work.slug, (work.units || []).map((unit) => [unit.index, unit.title])])),
  book_units: sha256Value(books.map((book) => [book.slug, (book.units || []).map((unit) => [unit.index, unit.title])])),
};
for (const [key, value] of Object.entries(recomputed)) {
  check(freeze.hashes[key] === value, `freeze hash mismatch: ${key}`);
}

for (const agent of ids.agents) check(Boolean(agent.name), `agent has no name: ${agent.id}`);
check(agents.size === ids.agents.length, "agent id collision");

if (failures.length) {
  console.error(`PHASE 0 FAILED with ${failures.length} issue(s):`);
  for (const failure of failures.slice(0, 50)) console.error(` - ${failure}`);
  process.exit(1);
}

console.log("PHASE 0 OK");
console.log(JSON.stringify(ids.counts, null, 2));
console.log(`source files frozen: ${Object.keys(freeze.files).length}`);
console.log(`unit titles frozen: ${ids.units.length}`);
