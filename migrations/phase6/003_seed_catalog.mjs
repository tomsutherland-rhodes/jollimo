// Phase 6 catalog seed.
//
// Draft migration program for the catalog context. It reads the frozen Phase 0
// identity sidecar plus the local catalogue/book sources and builds rows for
// catalog.work, agent, expression, publication, rights_statement, asset, unit,
// contribution, publication_event and slug_alias.
//
// Dry-run by default:
//   node migrations/phase6/003_seed_catalog.mjs
//
// Apply to a SHADOW database only:
//   PHASE6_DATABASE_URL=postgresql://... node migrations/phase6/003_seed_catalog.mjs --apply
//
// The target database must already have 001_target_schema.sql and
// 002_support_schema.sql applied. Do not point this at production.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WORK_DATES, AUTHOR_META } from "../../lib/catalogue-meta.mjs";

const FILE = fileURLToPath(import.meta.url);
const ROOT = resolve(dirname(FILE), "../..");
const ULID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function deterministicUlid(key) {
  const bytes = createHash("sha256").update(String(key)).digest();
  let value = BigInt("0x" + bytes.subarray(0, 16).toString("hex"));
  let out = "";
  for (let index = 0; index < 26; index += 1) {
    out = ULID_ALPHABET[Number(value & 31n)] + out;
    value >>= 5n;
  }
  return out;
}

const sha256 = (value) => createHash("sha256").update(String(value)).digest("hex");
const readJson = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));

function dateFromYear(year) {
  const number = Number(year);
  if (!Number.isFinite(number) || number <= 0) return null;
  return `${String(number).padStart(4, "0")}-01-01`;
}

function rightsStatus(text) {
  const value = String(text || "").trim();
  if (!value || /^unknown$/i.test(value)) return "unknown";
  if (/public domain|\bPD\b/i.test(value)) return "public_domain";
  return "unknown";
}

function rightsConfidence(text) {
  const value = String(text || "").trim();
  if (!value || /^unknown$/i.test(value)) return "unknown";
  if (/public domain|\bPD\b/i.test(value)) return "probable";
  return "unknown";
}

function publicationStatus(value) {
  return ["active", "superseded", "withdrawn"].includes(value) ? value : "active";
}

function publicationYear(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

function workStatus(value) {
  return ["public", "archive", "withdrawn"].includes(value) ? value : "public";
}

export function buildCatalogSeed() {
  const ids = readJson("migrations/phase0/ids.json");
  const books = readJson("rebuild-src/src/data/books.json");
  const bookBySlug = new Map(books.map((book) => [book.slug, book]));
  const publicationByWork = new Map();
  for (const publication of ids.publications) {
    if (!publicationByWork.has(publication.work_id)) publicationByWork.set(publication.work_id, publication);
  }

  const works = [];
  const agents = [];
  const expressions = [];
  const rights = [];
  const publications = [];
  const assets = [];
  const units = [];
  const contributions = [];
  const publicationEvents = [];
  const slugAliases = [];

  const seenAgents = new Set();
  const seenExpressions = new Set();
  const seenPublications = new Set();

  for (const agent of ids.agents) {
    if (seenAgents.has(agent.id)) continue;
    seenAgents.add(agent.id);
    const meta = AUTHOR_META[agent.name] || {};
    agents.push({
      id: agent.id,
      kind: "person",
      preferred_name: agent.name,
      sort_name: agent.name,
      birth: meta.born || null,
      death: meta.died || null,
      wikidata_id: null,
      viaf_id: null,
      openlibrary_id: null,
    });
  }

  for (const work of ids.works) {
    const date = WORK_DATES[work.slug] || {};
    works.push({
      id: work.id,
      canonical_slug: work.slug,
      title: work.title,
      original_language: "en",
      first_publication: dateFromYear(date.year),
      status: workStatus(work.status),
    });
    if (work.author_id) {
      contributions.push({
        id: deterministicUlid(`contribution:${work.id}:${work.author_id}`),
        agent_id: work.author_id,
        work_id: work.id,
        expression_id: null,
        role: "author",
        ordinal: 1,
      });
    }
    if (work.slug) {
      slugAliases.push({ slug: work.slug, entity_type: "work", entity_id: work.id, is_canonical: true });
    }
  }

  for (const expression of ids.expressions) {
    if (seenExpressions.has(expression.id)) continue;
    seenExpressions.add(expression.id);
    expressions.push({
      id: expression.id,
      work_id: expression.work_id,
      kind: expression.kind || "original",
      language: expression.language || "en",
      title: expression.title || "",
      date: null,
      derived_from: null,
    });
  }

  for (const publication of ids.publications) {
    if (seenPublications.has(publication.id)) continue;
    seenPublications.add(publication.id);
    const book = bookBySlug.get(publication.slug);
    if (!book) throw new Error(`catalogue book missing for publication ${publication.slug}`);
    const rightsId = deterministicUlid(`rights:${publication.id}`);
    const bookUnits = book.units || [];
    const publicationText = bookUnits.map((unit) => String(unit.text || "")).join("\n");
    const publicationHash = sha256(publicationText);
    rights.push({
      id: rightsId,
      status: rightsStatus(book.rights),
      basis: book.rights || null,
      confidence: rightsConfidence(book.rights),
      source: "books.json",
      note: null,
    });
    publications.push({
      id: publication.id,
      expression_id: publication.expression_id,
      slug: publication.slug,
      publisher: null,
      place: null,
      year: publicationYear(publication.year),
      format: "text",
      source: book.source || null,
      source_url: null,
      rights_id: rightsId,
      status: publicationStatus(publication.status),
      text_hash: publicationHash,
      ocr_status: "none",
      proofread: false,
    });
    if (publication.slug) {
      slugAliases.push({ slug: publication.slug, entity_type: "publication", entity_id: publication.id, is_canonical: true });
    }
    const date = WORK_DATES[book.slug] || WORK_DATES[publication.slug];
    const eventDate = date ? dateFromYear(date.year) : null;
    if (date && eventDate) {
      publicationEvents.push({
        id: deterministicUlid(`publication-event:${publication.id}:first`),
        publication_id: publication.id,
        kind: "first_publication",
        date: eventDate,
        place: null,
        publisher: null,
        confidence: ["verified", "probable", "unknown"].includes(date.confidence) ? date.confidence : "unknown",
        source: Array.isArray(date.sources) ? date.sources.join("; ") : (date.sources || null),
        checked_at: date.checkedAt || new Date().toISOString(),
      });
    }
  }

  const publicationById = new Map(publications.map((publication) => [publication.id, publication]));
  for (const unit of ids.units) {
    const publication = publicationById.get(unit.publication_id);
    if (!publication) throw new Error(`publication missing for unit ${unit.id}`);
    const book = bookBySlug.get(publication.slug);
    const textUnit = book?.units?.[unit.ordinal - 1];
    if (!textUnit || typeof textUnit.text !== "string") {
      throw new Error(`book text missing for unit ${publication.slug}#${unit.ordinal}`);
    }
    const assetId = deterministicUlid(`asset:${unit.id}`);
    const text = textUnit.text;
    assets.push({
      id: assetId,
      storage_key: `unit/${publication.slug}/${unit.ordinal}`,
      media_type: "text/html",
      bytes: Buffer.byteLength(text, "utf8"),
      sha256: sha256(text),
    });
    units.push({
      id: unit.id,
      publication_id: unit.publication_id,
      ordinal: unit.ordinal,
      title: unit.title,
      word_count: unit.words,
      content_asset_id: assetId,
      text_hash: unit.text_hash || sha256(text),
    });
  }

  return {
    tables: {
      work: works,
      agent: agents,
      rights_statement: rights,
      expression: expressions,
      publication: publications,
      asset: assets,
      unit: units,
      contribution: contributions,
      publication_event: publicationEvents,
      slug_alias: slugAliases,
    },
    counts: {
      works: works.length,
      agents: agents.length,
      expressions: expressions.length,
      publications: publications.length,
      rights: rights.length,
      assets: assets.length,
      units: units.length,
      contributions: contributions.length,
      publicationEvents: publicationEvents.length,
      slugAliases: slugAliases.length,
    },
  };
}

async function insertRows(client, table, rows, batchSize = 200) {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]);
  for (let start = 0; start < rows.length; start += batchSize) {
    const batch = rows.slice(start, start + batchSize);
    const params = [];
    const tuples = batch.map((row) => "(" + columns.map((column) => {
      params.push(row[column] ?? null);
      return `$${params.length}`;
    }).join(", ") + ")");
    await client.query(
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES ${tuples.join(", ")}`,
      params,
    );
  }
}

export async function seedCatalog(client) {
  const seed = buildCatalogSeed();
  const tables = seed.tables;
  for (const [name, rows] of Object.entries(tables)) {
    await insertRows(client, `catalog.${name}`, rows);
  }
  return seed.counts;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(FILE);
if (isMain) {
  if (!process.argv.includes("--apply")) {
    const seed = buildCatalogSeed();
    console.log(JSON.stringify({ mode: "dry-run", counts: seed.counts }, null, 2));
  } else {
    const url = process.env.PHASE6_DATABASE_URL;
    if (!url) throw new Error("PHASE6_DATABASE_URL is required for --apply; point it at the shadow database, never production.");
    const { default: pg } = await import("pg");
    const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20000, ssl: { rejectUnauthorized: false } });
    await client.connect();
    try {
      await client.query("BEGIN");
      const counts = await seedCatalog(client);
      await client.query("COMMIT");
      console.log(JSON.stringify({ mode: "applied", counts }, null, 2));
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      await client.end();
    }
  }
}
