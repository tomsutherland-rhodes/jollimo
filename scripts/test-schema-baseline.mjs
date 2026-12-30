// Verify db/schema-baseline.sql applies cleanly from nothing. Runs inside a
// transaction in a temporary schema (`door_selftest`) and rolls everything
// back, so production is not changed even if a check fails.
import { readFileSync } from "node:fs";
import { withProductionClient } from "./pg-pooler.mjs";

const baseline = readFileSync("db/schema-baseline.sql", "utf8");
const sql = baseline.replace(/\bdoor\b/g, "door_selftest");
await withProductionClient(async (client) => {
  await client.query("begin");
  try {
    await client.query(sql);
    const tables = await client.query("select count(*)::int as n from information_schema.tables where table_schema='door_selftest' and table_type='BASE TABLE'");
    const functions = await client.query("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='door_selftest' and p.prokind='f'");
    const indexes = await client.query("select count(*)::int as n from pg_indexes where schemaname='door_selftest'");
    const migrations = await client.query("select count(*)::int as n from door_selftest.schema_migrations");
    if (tables.rows[0].n < 40 || functions.rows[0].n < 4) throw new Error("baseline produced an incomplete schema");
    console.log(JSON.stringify({ ok: true, schema: "door_selftest", tables: tables.rows[0].n, functions: functions.rows[0].n, indexes: indexes.rows[0].n, schemaMigrationsTable: migrations.rows[0].n === 0 }, null, 2));
  } finally {
    await client.query("rollback");
  }
});
