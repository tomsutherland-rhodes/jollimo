// Additive full-text quote corpus schema + search function. Run with --apply.
import { readFileSync } from "node:fs";
import { withProductionClient } from "./pg-pooler.mjs";

const apply = process.argv.includes("--apply");
const sql = readFileSync(new URL("./migrations/2026-12-30-quote-corpus.sql", import.meta.url), "utf8");

await withProductionClient(async (client) => {
  if (!apply) {
    const existing = await client.query("select to_regclass('door.quote_corpus') as table, to_regprocedure('door.search_quote_units(text,integer)') as fn");
    console.log(JSON.stringify({ ok: true, dryRun: true, sqlBytes: Buffer.byteLength(sql), existing: existing.rows[0], applyWith: "--apply" }, null, 2));
    return;
  }
  await client.query("begin");
  try {
    await client.query(sql);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
  const shape = await client.query(
    "select table_name, column_name, data_type from information_schema.columns where table_schema='door' and table_name='quote_corpus' and column_name in ('unit_key','text','tsv') order by column_name",
  );
  if (shape.rowCount !== 3) throw new Error("quote_corpus table is incomplete");
  const fn = await client.query(
    "select pg_get_function_result(p.oid) as result from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='door' and p.proname='search_quote_units'",
  );
  if (!fn.rows[0]?.result?.includes("headline")) throw new Error("quote search function does not return headline");
  console.log(JSON.stringify({ ok: true, applied: true, columns: shape.rows, function: fn.rows[0].result.replace(/\s+/g, " ") }, null, 2));
});
