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

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WORK_DATES, AUTHOR_META } from "../../lib/catalogue-meta.mjs";
import { BOXES } from "../../lib/atlas-data.mjs";
import { deterministicUlid, insertRows, sha256 } from "./_util.mjs";
import { LEGACY_ARABY } from "./_legacy.mjs";

const FILE = fileURLToPath(import.meta.url);
const ROOT = resolve(dirname(FILE), "../..");
const readJson = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));

function dateFromYear(year) {
  const number = Number(year);
  if (!Number.isFinite(number) || number <= 0) return null;
  return `${String(number).padStart(4, "0")}-01-01`;
}

function dateFromMeta(value) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return dateFromYear(value);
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

function slugify(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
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
  const subjects = [];
  const workSubjects = [];
  const collections = [];
  const collectionItems = [];
  const lenses = [];
  const workLenses = [];
  const identifiers = [];

  const seenAgents = new Set();
  const seenExpressions = new Set();
  const seenPublications = new Set();
  const subjectByKey = new Map();
  const collectionByLabel = new Map();
  const collectionOrdinals = new Map();
  const lensBySlug = new Map();
  const seenIdentifiers = new Set();
  const ensureSubject = (scheme, label) => {
    const key = `${scheme}:${label}`;
    if (!subjectByKey.has(key)) {
      const id = deterministicUlid(`subject:${scheme}:${slugify(label)}`);
      subjectByKey.set(key, id);
      subjects.push({ id, scheme, label, parent_id: null });
    }
    return subjectByKey.get(key);
  };
  const ensureCollection = (label) => {
    if (!collectionByLabel.has(label)) {
      const id = deterministicUlid(`collection:${slugify(label)}`);
      collectionByLabel.set(label, id);
      collections.push({
        id,
        slug: slugify(label),
        title: label,
        kind: "canon",
        description: null,
        visibility: "public",
      });
      collectionOrdinals.set(id, 0);
    }
    const id = collectionByLabel.get(label);
    const ordinal = (collectionOrdinals.get(id) || 0) + 1;
    collectionOrdinals.set(id, ordinal);
    return { id, ordinal };
  };
  const ensureLens = (box) => {
    if (!lensBySlug.has(box.slug)) {
      const id = deterministicUlid(`lens:${box.slug}`);
      lensBySlug.set(box.slug, id);
      lenses.push({
        id,
        label: box.name,
        scope: box.scope,
        color: box.color,
        description: box.short || null,
      });
    }
    return lensBySlug.get(box.slug);
  };
  const boxBySlug = new Map(BOXES.map((box) => [box.slug, box]));
  for (const box of BOXES) ensureLens(box);

  for (const agent of ids.agents) {
    if (seenAgents.has(agent.id)) continue;
    seenAgents.add(agent.id);
    const meta = AUTHOR_META[agent.name] || {};
    agents.push({
      id: agent.id,
      kind: "person",
      preferred_name: agent.name,
      sort_name: agent.name,
      birth: dateFromMeta(meta.born),
      death: dateFromMeta(meta.died),
      wikidata_id: null,
      viaf_id: null,
      openlibrary_id: null,
    });
  }

  for (const work of ids.works) {
    const date = WORK_DATES[work.slug] || {};
    const book = bookBySlug.get(work.slug);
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
    if (book) {
      const subjectIds = new Set();
      if (book.region) subjectIds.add(ensureSubject("region", book.region));
      if (book.section) subjectIds.add(ensureSubject("genre", book.section));
      for (const subjectId of subjectIds) {
        workSubjects.push({ work_id: work.id, subject_id: subjectId });
      }
      if (book.collection) {
        const collection = ensureCollection(book.collection);
        collectionItems.push({
          collection_id: collection.id,
          work_id: work.id,
          ordinal: collection.ordinal,
          note: null,
          added_by: null,
        });
      }
      const box = boxBySlug.get((AUTHOR_META[book.author] || {}).box);
      if (box) {
        workLenses.push({
          work_id: work.id,
          lens_id: ensureLens(box),
          weight: null,
          source: "author-box",
        });
      }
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
    const gutenberg = String(book.source || "").match(/gutenberg\.org\/ebooks\/(\d+)|Project Gutenberg\s*#\s*(\d+)/i);
    if (gutenberg) {
      const value = gutenberg[1] || gutenberg[2];
      const key = `gutenberg:${value}`;
      if (!seenIdentifiers.has(key)) {
        seenIdentifiers.add(key);
        identifiers.push({
          id: deterministicUlid(`identifier:${key}`),
          entity_type: "publication",
          entity_id: publication.id,
          scheme: "gutenberg",
          value,
          url: `https://www.gutenberg.org/ebooks/${value}`,
          confidence: "probable",
        });
      }
    }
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

  // Araby is no longer a public catalogue entry, but legacy annotations,
  // definitions, reading progress, claims and verdicts still point at it.
  // Retain a withdrawn Work/Publication/Unit so those referents survive the
  // ontology migration without putting it back on the public shelf.
  if (!ids.works.some((work) => work.slug === LEGACY_ARABY.slug)) {
    works.push({
      id: LEGACY_ARABY.workId,
      canonical_slug: LEGACY_ARABY.slug,
      title: LEGACY_ARABY.title,
      original_language: "en",
      first_publication: `${LEGACY_ARABY.year}-01-01`,
      status: "withdrawn",
    });
    expressions.push({
      id: LEGACY_ARABY.expressionId,
      work_id: LEGACY_ARABY.workId,
      kind: "original",
      language: "en",
      title: LEGACY_ARABY.title,
      date: null,
      derived_from: null,
    });
    rights.push({
      id: LEGACY_ARABY.rightsId,
      status: "unknown",
      basis: null,
      confidence: "unknown",
      source: "legacy-withdrawn",
      note: "Araby retained as a withdrawn identity for live referents",
    });
    publications.push({
      id: LEGACY_ARABY.publicationId,
      expression_id: LEGACY_ARABY.expressionId,
      slug: LEGACY_ARABY.slug,
      publisher: null,
      place: null,
      year: LEGACY_ARABY.year,
      format: "text",
      source: LEGACY_ARABY.source,
      source_url: null,
      rights_id: LEGACY_ARABY.rightsId,
      status: "withdrawn",
      text_hash: LEGACY_ARABY.textHash,
      ocr_status: "none",
      proofread: false,
    });
    assets.push({
      id: LEGACY_ARABY.assetId,
      storage_key: `legacy/${LEGACY_ARABY.slug}/1`,
      media_type: "text/html",
      bytes: LEGACY_ARABY.bytes,
      sha256: sha256(LEGACY_ARABY.text),
    });
    units.push({
      id: LEGACY_ARABY.unitId,
      publication_id: LEGACY_ARABY.publicationId,
      ordinal: 1,
      title: LEGACY_ARABY.unit.title,
      word_count: LEGACY_ARABY.unit.words,
      content_asset_id: LEGACY_ARABY.assetId,
      text_hash: LEGACY_ARABY.textHash,
    });
    contributions.push({
      id: LEGACY_ARABY.contributionId,
      agent_id: LEGACY_ARABY.authorId,
      work_id: LEGACY_ARABY.workId,
      expression_id: null,
      role: "author",
      ordinal: 1,
    });
    publicationEvents.push({
      id: LEGACY_ARABY.eventId,
      publication_id: LEGACY_ARABY.publicationId,
      kind: "first_publication",
      date: `${LEGACY_ARABY.year}-01-01`,
      place: null,
      publisher: null,
      confidence: "unknown",
      source: "legacy-withdrawn",
      checked_at: "2026-12-17T00:00:00.000Z",
    });
    slugAliases.push({
      slug: LEGACY_ARABY.slug,
      entity_type: "work",
      entity_id: LEGACY_ARABY.workId,
      is_canonical: false,
    });
    slugAliases.push({
      slug: LEGACY_ARABY.slug,
      entity_type: "publication",
      entity_id: LEGACY_ARABY.publicationId,
      is_canonical: false,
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
      subject: subjects,
      work_subject: workSubjects,
      collection: collections,
      collection_item: collectionItems,
      lens: lenses,
      work_lens: workLenses,
      identifier: identifiers,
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
      subjects: subjects.length,
      workSubjects: workSubjects.length,
      collections: collections.length,
      collectionItems: collectionItems.length,
      lenses: lenses.length,
      workLenses: workLenses.length,
      identifiers: identifiers.length,
    },
  };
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
