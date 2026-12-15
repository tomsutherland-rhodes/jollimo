// PHASE 0 — mint stable sidecar IDs without touching live keys.
//
// Writes:
//   migrations/phase0/ids.json
//   migrations/phase0/freeze.json
//
// IDs are ULIDs. The mapping is the only place they live until Phase 1.
// Re-running without --force refuses to overwrite an existing mapping.

import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { CATALOGUE } from "../lib/catalogue.mjs";

const ROOT = process.cwd();
const OUT = join(ROOT, "migrations", "phase0");
const IDS_PATH = join(OUT, "ids.json");
const FREEZE_PATH = join(OUT, "freeze.json");

if (existsSync(IDS_PATH) && !process.argv.includes("--force")) {
  throw new Error(`${relative(ROOT, IDS_PATH)} already exists; refusing to overwrite. Use --force only for a deliberate reset.`);
}

const ENCODING = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ULID_RE = /^[0-9A-HJKMNP-TV-Z]{26}$/;

function encodeTime(ms) {
  let time = "";
  let value = ms;
  for (let i = 0; i < 10; i += 1) {
    time = ENCODING[value % 32] + time;
    value = Math.floor(value / 32);
  }
  return time;
}

function encodeRandom() {
  const bytes = randomBytes(10);
  let bits = 0n;
  for (const byte of bytes) bits = (bits << 8n) | BigInt(byte);
  let out = "";
  for (let i = 0; i < 16; i += 1) {
    out = ENCODING[Number(bits & 31n)] + out;
    bits >>= 5n;
  }
  return out;
}

function ulid(now = Date.now()) {
  return encodeTime(now) + encodeRandom();
}

function sha256File(path) {
  const hash = createHash("sha256");
  hash.update(readFileSync(path));
  return hash.digest("hex");
}

function sha256Value(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function unique(values) {
  return [...new Set(values)];
}

function assertUnique(rows, selector, label) {
  const seen = new Set();
  for (const row of rows) {
    const key = selector(row);
    if (seen.has(key)) throw new Error(`${label} duplicate key: ${key}`);
    seen.add(key);
  }
}

const books = JSON.parse(readFileSync(join(ROOT, "rebuild-src", "src", "data", "books.json"), "utf8"));
const catalogue = CATALOGUE;
const catalogueSlugs = new Set(catalogue.map((work) => work.slug));
const bookSlugs = new Set(books.map((book) => book.slug));
const workSlugs = unique([...catalogueSlugs, ...bookSlugs]).sort();
const catalogueBySlug = new Map(catalogue.map((work) => [work.slug, work]));
const bookBySlug = new Map(books.map((book) => [book.slug, book]));

const generatedAt = new Date().toISOString();
const titleMismatches = [];
const authorMismatches = [];
const unitCountMismatches = [];
const unitTitleMismatches = [];
const unitWordMismatches = [];
const works = [];
const agentsByName = new Map();
const expressions = [];
const publications = [];
const units = [];
const seenUnitKeys = new Set();
const seenPublicationSlugs = new Set();

function agentFor(name) {
  if (!name) return null;
  if (!agentsByName.has(name)) {
    agentsByName.set(name, { id: ulid(), name });
  }
  return agentsByName.get(name);
}

for (const slug of workSlugs) {
  const cat = catalogueBySlug.get(slug);
  const book = bookBySlug.get(slug);
  const status = cat && book ? "public" : cat ? "catalogue_only" : "archive";
  const title = cat?.title || book?.title || slug;
  const author = cat?.author || book?.author || "";
  if (cat && book && cat.title !== book.title) {
    titleMismatches.push({ slug, catalogue: cat.title, book: book.title });
  }
  if (cat && book && cat.author !== book.author) {
    authorMismatches.push({ slug, catalogue: cat.author, book: book.author });
  }
  if (cat && book && cat.units?.length !== book.units?.length) {
    unitCountMismatches.push({ slug, catalogue: cat.units?.length || 0, book: book.units?.length || 0 });
  }
  if (cat && book) {
    const bookUnits = new Map((book.units || []).map((unit, offset) => [Number(unit.index) || offset + 1, unit]));
    for (const [offset, unit] of (cat.units || []).entries()) {
      const ordinal = Number(unit.index) || offset + 1;
      const other = bookUnits.get(ordinal);
      if (!other) continue;
      if (unit.title !== other.title) unitTitleMismatches.push({ slug, ordinal, catalogue: unit.title, book: other.title });
      if (unit.words !== other.words) unitWordMismatches.push({ slug, ordinal, catalogue: unit.words, book: other.words });
    }
  }
  const agent = agentFor(author);
  const work = {
    id: ulid(),
    slug,
    title,
    author,
    author_id: agent?.id || null,
    status,
  };
  works.push(work);
  const expression = {
    id: ulid(),
    work_id: work.id,
    kind: "original",
    language: "en",
    title,
  };
  expressions.push(expression);

  if (book) {
    if (seenPublicationSlugs.has(book.slug)) throw new Error(`publication duplicate slug: ${book.slug}`);
    seenPublicationSlugs.add(book.slug);
    const publication = {
      id: ulid(),
      expression_id: expression.id,
      work_id: work.id,
      slug: book.slug,
      title: book.title,
      year: book.year ?? null,
      status: status === "public" ? "active" : "archive",
      source: "phase0-sidecar",
    };
    publications.push(publication);

    for (const [offset, unit] of (book.units || []).entries()) {
      const ordinal = Number(unit.index) || offset + 1;
      const key = `${slug}::${ordinal}`;
      if (seenUnitKeys.has(key)) throw new Error(`unit duplicate key: ${key}`);
      seenUnitKeys.add(key);
      units.push({
        id: ulid(),
        work_id: work.id,
        publication_id: publication.id,
        ordinal,
        title: unit.title,
        words: unit.words,
        text_hash: createHash("sha256").update(String(unit.text || "")).digest("hex"),
        legacy_key: key,
        legacy_runtime_key: `${slug}::${ordinal}::${unit.title}`,
        runtime_aliases: [`${slug}::${unit.title}`],
        source: "book",
      });
    }
  } else {
    // Catalogue-only works still get a pending unit identity so search and
    // annotations have a stable target in Phase 1.
    for (const [offset, unit] of (cat?.units || []).entries()) {
      const ordinal = Number(unit.index) || offset + 1;
      const key = `${slug}::${ordinal}`;
      if (seenUnitKeys.has(key)) throw new Error(`unit duplicate key: ${key}`);
      seenUnitKeys.add(key);
      units.push({
        id: ulid(),
        work_id: work.id,
        publication_id: null,
        ordinal,
        title: unit.title,
        words: unit.words,
        legacy_key: key,
        legacy_runtime_key: `${slug}::${ordinal}::${unit.title}`,
        runtime_aliases: [`${slug}::${unit.title}`],
        source: "catalogue",
        pending_publication: true,
      });
    }
  }
}

// Catalogue units missing from an existing book are also pending publication
// units. This should be zero except for the known 8/81 split, but the check
// makes the state explicit.
for (const work of catalogue) {
  const book = bookBySlug.get(work.slug);
  if (!book) continue;
  const bookIndexes = new Set((book.units || []).map((unit, offset) => Number(unit.index) || offset + 1));
  for (const [offset, unit] of (work.units || []).entries()) {
    const ordinal = Number(unit.index) || offset + 1;
    if (bookIndexes.has(ordinal)) continue;
    const key = `${work.slug}::${ordinal}`;
    if (seenUnitKeys.has(key)) continue;
    seenUnitKeys.add(key);
    units.push({
      id: ulid(),
      work_id: works.find((row) => row.slug === work.slug).id,
      publication_id: publications.find((row) => row.slug === work.slug)?.id || null,
      ordinal,
      title: unit.title,
      words: unit.words,
      legacy_key: key,
      legacy_runtime_key: `${work.slug}::${ordinal}::${unit.title}`,
      runtime_aliases: [`${work.slug}::${unit.title}`],
      source: "catalogue",
      pending_publication: true,
    });
  }
}

const runtimeAliasOwners = new Map();
for (const unit of units) {
  unit.runtime_aliases = [...new Set(unit.runtime_aliases || [])].filter((alias) => {
    if (runtimeAliasOwners.has(alias)) return false;
    runtimeAliasOwners.set(alias, unit.legacy_key);
    return true;
  });
}
const agents = [...agentsByName.values()].sort((a, b) => a.name.localeCompare(b.name));
const allUnits = units.sort((a, b) => a.legacy_key.localeCompare(b.legacy_key));
const allWorks = works.sort((a, b) => a.slug.localeCompare(b.slug));
const allPublications = publications.sort((a, b) => a.slug.localeCompare(b.slug));
const allExpressions = expressions.sort((a, b) => a.work_id.localeCompare(b.work_id));

assertUnique(allWorks, (row) => row.slug, "work");
assertUnique(allPublications, (row) => row.slug, "publication");
assertUnique(allUnits, (row) => row.legacy_key, "unit");
assertUnique(allUnits, (row) => row.id, "unit id");
assertUnique(allWorks, (row) => row.id, "work id");
assertUnique(allPublications, (row) => row.id, "publication id");
assertUnique(allExpressions, (row) => row.id, "expression id");
assertUnique(agents, (row) => row.id, "agent id");

const allIds = [...allWorks, ...allExpressions, ...allPublications, ...allUnits, ...agents].map((row) => row.id);
if (new Set(allIds).size !== allIds.length) throw new Error("duplicate ULID across entity types");
for (const id of allIds) if (!ULID_RE.test(id)) throw new Error(`invalid ULID: ${id}`);

const files = {
  "lib/catalogue.mjs": "lib/catalogue.mjs",
  "lib/catalogue-meta.mjs": "lib/catalogue-meta.mjs",
  "lib/atlas-data.mjs": "lib/atlas-data.mjs",
  "rebuild-src/src/data/books.json": "rebuild-src/src/data/books.json",
  "search-index.json": "search-index.json",
};
const fileHashes = {};
for (const [label, path] of Object.entries(files)) {
  fileHashes[label] = { sha256: sha256File(join(ROOT, path)), bytes: readFileSync(join(ROOT, path)).length };
}

const ids = {
  version: 1,
  phase: 0,
  generated_at: generatedAt,
  source: "phase0-sidecar",
  counts: {
    works: allWorks.length,
    public_works: allWorks.filter((row) => row.status === "public").length,
    catalogue_only_works: allWorks.filter((row) => row.status === "catalogue_only").length,
    archive_works: allWorks.filter((row) => row.status === "archive").length,
    agents: agents.length,
    expressions: allExpressions.length,
    publications: allPublications.length,
    units: allUnits.length,
    book_units: allUnits.filter((row) => row.source === "book").length,
    pending_units: allUnits.filter((row) => row.pending_publication).length,
    catalogue_units: catalogue.reduce((sum, work) => sum + (work.units?.length || 0), 0),
    book_store_units: books.reduce((sum, book) => sum + (book.units?.length || 0), 0),
  },
  works: allWorks,
  agents,
  expressions: allExpressions,
  publications: allPublications,
  units: allUnits,
};

const freeze = {
  version: 1,
  phase: 0,
  generated_at: generatedAt,
  source_snapshot: process.env.PHASE0_SNAPSHOT || null,
  files: fileHashes,
  counts: ids.counts,
  hashes: {
    work_slugs: sha256Value(allWorks.map((row) => row.slug)),
    work_titles: sha256Value(allWorks.map((row) => [row.slug, row.title])),
    unit_titles: sha256Value(allUnits.map((row) => [row.legacy_key, row.title])),
    unit_runtime_keys: sha256Value(allUnits.map((row) => row.legacy_runtime_key)),
    runtime_aliases: sha256Value(allUnits.map((row) => [row.legacy_key, row.runtime_aliases || []])),
    catalogue_units: sha256Value(catalogue.map((work) => [work.slug, (work.units || []).map((unit) => [unit.index, unit.title])])),
    book_units: sha256Value(books.map((book) => [book.slug, (book.units || []).map((unit) => [unit.index, unit.title])])),
  },
  mismatches: {
    title_mismatches: titleMismatches,
    author_mismatches: authorMismatches,
    unit_count_mismatches: unitCountMismatches,
    unit_title_mismatches: unitTitleMismatches,
    unit_word_mismatches: unitWordMismatches,
  },
  rules: {
    slugs_frozen: true,
    unit_titles_frozen: true,
    live_keys_unchanged: true,
    no_notes_or_reading_rows_written: true,
  },
};

mkdirSync(OUT, { recursive: true });
writeFileSync(IDS_PATH, JSON.stringify(ids, null, 2));
writeFileSync(FREEZE_PATH, JSON.stringify(freeze, null, 2));

console.log("PHASE 0 mapping written");
console.log(JSON.stringify(ids.counts, null, 2));
console.log(`title mismatches: ${titleMismatches.length}`);
console.log(`author mismatches: ${authorMismatches.length}`);
console.log(`unit count mismatches: ${unitCountMismatches.length}`);
console.log(`unit title mismatches: ${unitTitleMismatches.length}`);
console.log(`unit word mismatches: ${unitWordMismatches.length}`);
console.log(`ids: ${relative(ROOT, IDS_PATH)}`);
console.log(`freeze: ${relative(ROOT, FREEZE_PATH)}`);
