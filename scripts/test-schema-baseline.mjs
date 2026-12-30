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
    const liveTables = await client.query("select count(*)::int as n from information_schema.tables where table_schema='door' and table_type='BASE TABLE'");
    const liveFunctions = await client.query("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='door' and p.prokind='f'");
    const liveIndexes = await client.query("select count(*)::int as n from pg_indexes where schemaname='door'");
    if (tables.rows[0].n !== liveTables.rows[0].n || functions.rows[0].n !== liveFunctions.rows[0].n || indexes.rows[0].n !== liveIndexes.rows[0].n) {
      throw new Error(`baseline object counts differ from live door schema: tables ${tables.rows[0].n}/${liveTables.rows[0].n}, functions ${functions.rows[0].n}/${liveFunctions.rows[0].n}, indexes ${indexes.rows[0].n}/${liveIndexes.rows[0].n}`);
    }
    const publicExecute = await client.query("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='door_selftest' and has_function_privilege('public', p.oid, 'execute')");
    if (publicExecute.rows[0].n !== 0) throw new Error("baseline left a door function executable by PUBLIC");
    const totpPrivilege = await client.query("select has_function_privilege('service_role', 'door_selftest.consume_operator_totp(uuid,bigint)', 'execute') as ok");
    if (totpPrivilege.rows[0].ok !== true) throw new Error("service_role cannot execute consume_operator_totp after baseline restore");
    console.log(JSON.stringify({ ok: true, schema: "door_selftest", tables: tables.rows[0].n, functions: functions.rows[0].n, indexes: indexes.rows[0].n, schemaMigrationsTable: migrations.rows[0].n === 0 }, null, 2));
  } finally {
    await client.query("rollback");
  }
});
