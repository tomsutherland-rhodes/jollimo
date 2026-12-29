// Import the complete text of every public catalogue unit into door.quote_corpus.
// Units are split into overlapping word ranges (chunks) so even a million-character
// unit has a safe tsvector, and the reader's fixed word indices stay authoritative.
// Source is the local generated books.json (not committed); the importer is
// idempotent and only writes when --apply is supplied.
import { existsSync, readFileSync } from "node:fs";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { withProductionClient } from "./pg-pooler.mjs";

const CHUNK_WORDS = 7000;
const CHUNK_OVERLAP = 200;
const apply = process.argv.includes("--apply");
const sourcePath = new URL("../rebuild-src/src/data/books.json", import.meta.url);
if (!existsSync(sourcePath)) throw new Error("rebuild-src/src/data/books.json is missing; the complete corpus cannot be built");
const books = JSON.parse(readFileSync(sourcePath, "utf8"));
const bySlug = new Map(books.map((book) => [book.slug, book]));
const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
const rows = [];
const skipped = [];
const unitStats = [];

for (const work of CATALOGUE) {
  const source = bySlug.get(work.slug);
  if (!source) {
    skipped.push({ slug: work.slug, reason: "missing book" });
    continue;
  }
  for (const unit of source.units || []) {
    const text = clean((unit.blocks || []).flatMap((block) => block.lines || []).join(" "));
    if (!text) {
      skipped.push({ slug: work.slug, chapter: unit.index, reason: "no text" });
      continue;
    }
    const chapter = String(unit.index);
    const unitKey = `${work.slug}::${chapter}`;
    const tokens = text.split(/\s+/).filter(Boolean);
    unitStats.push({ chars: text.length, words: tokens.length, units: 1, chunks: 0 });
    let start = 0;
    let chunkIndex = 0;
    while (start < tokens.length) {
      const end = Math.min(tokens.length, start + CHUNK_WORDS);
      const chunkTokens = tokens.slice(start, end);
      rows.push({
        chunk_key: `${unitKey}::${chunkIndex}`,
        unit_key: unitKey,
        chunk_index: chunkIndex,
        word_start: start,
        word_end: end - 1,
        book_slug: work.slug,
        chapter,
        unit_title: unit.title || work.title,
        book_title: work.title,
        author: work.author || "",
        genre: work.genre || "",
        href: `/book/${work.slug}/${chapter}/`,
        text: chunkTokens.join(" "),
        words: chunkTokens.length,
      });
      unitStats[unitStats.length - 1].chunks += 1;
      chunkIndex += 1;
      if (end === tokens.length) break;
      start = Math.max(start + 1, end - CHUNK_OVERLAP);
    }
  }
}

const chars = unitStats.reduce((sum, row) => sum + row.chars, 0);
const chunkChars = rows.reduce((sum, row) => sum + row.text.length, 0);
const summary = {
  ok: true,
  books: CATALOGUE.length,
  units: unitStats.length,
  chunks: rows.length,
  skipped: skipped.length,
  chars,
  chunkChars,
  megabytes: Number((chars / 1048576).toFixed(1)),
  duplicateKeys: rows.length - new Set(rows.map((row) => row.chunk_key)).size,
  duplicateUnitChunks: rows.length - new Set(rows.map((row) => `${row.unit_key}::${row.chunk_index}`)).size,
  minChunkChars: Math.min(...rows.map((row) => row.text.length)),
  maxChunkChars: Math.max(...rows.map((row) => row.text.length)),
  maxChunkWords: Math.max(...rows.map((row) => row.words)),
};
if (summary.duplicateKeys || summary.duplicateUnitChunks) throw new Error("duplicate corpus chunk keys");

if (!apply) {
  console.log(JSON.stringify({ ...summary, dryRun: true, applyWith: "--apply" }, null, 2));
  process.exit(0);
}

const started = Date.now();
await withProductionClient(async (client) => {
  const exists = await client.query("select to_regclass('door.quote_corpus') as table");
  if (!exists.rows[0]?.table) throw new Error("Run db-migrate-quote-corpus.mjs --apply first");
  const before = await client.query("select pg_size_pretty(pg_database_size(current_database())) as size");
  await client.query("begin");
  try {
    for (let offset = 0; offset < rows.length; offset += 40) {
      const batch = rows.slice(offset, offset + 40);
      await client.query(
        `insert into door.quote_corpus
           (chunk_key, unit_key, chunk_index, word_start, word_end, book_slug, chapter, unit_title, book_title, author, genre, href, text, words)
         select x.chunk_key, x.unit_key, x.chunk_index, x.word_start, x.word_end, x.book_slug, x.chapter,
                x.unit_title, x.book_title, x.author, x.genre, x.href, x.text, x.words
         from jsonb_to_recordset($1::jsonb) as x(
           chunk_key text, unit_key text, chunk_index integer, word_start integer, word_end integer,
           book_slug text, chapter text, unit_title text, book_title text,
           author text, genre text, href text, text text, words integer
         )
         on conflict (chunk_key) do update set
           unit_key = excluded.unit_key,
           chunk_index = excluded.chunk_index,
           word_start = excluded.word_start,
           word_end = excluded.word_end,
           book_slug = excluded.book_slug,
           chapter = excluded.chapter,
           unit_title = excluded.unit_title,
           book_title = excluded.book_title,
           author = excluded.author,
           genre = excluded.genre,
           href = excluded.href,
           text = excluded.text,
           words = excluded.words`,
        [JSON.stringify(batch)],
      );
    }
    await client.query(
      "delete from door.quote_corpus where not (chunk_key = any($1::text[]))",
      [rows.map((row) => row.chunk_key)],
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
  const count = await client.query(
    "select count(*)::int as n, count(distinct unit_key)::int as units, coalesce(sum(words),0)::bigint as words from door.quote_corpus",
  );
  if (count.rows[0].n !== rows.length) throw new Error(`corpus import count mismatch: ${count.rows[0].n} vs ${rows.length}`);
  const after = await client.query("select pg_size_pretty(pg_database_size(current_database())) as size");
  console.log(JSON.stringify({
    ...summary,
    applied: true,
    rows: count.rows[0].n,
    storedUnits: count.rows[0].units,
    storedWordsWithOverlap: Number(count.rows[0].words),
    databaseBefore: before.rows[0].size,
    databaseAfter: after.rows[0].size,
    seconds: Math.round((Date.now() - started) / 1000),
  }, null, 2));
});
