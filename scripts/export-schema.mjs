// Snapshot the live door schema into db/schema-baseline.sql so a fresh
// environment can be rebuilt without the undocumented legacy tables.
// Read-only against production; writes only the local baseline file.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { withProductionClient } from "./pg-pooler.mjs";

const OUT = "db/schema-baseline.sql";
const quoteIdent = (value) => `"${String(value).replace(/"/g, '""')}"`;
const qualified = (name) => `${quoteIdent("door")}.${quoteIdent(name)}`;

await withProductionClient(async (client) => {
  const columns = await client.query(`
    select c.table_name, c.column_name, c.ordinal_position, c.is_nullable, c.column_default,
           c.is_identity, c.identity_generation, c.is_generated, c.generation_expression,
           format_type(a.atttypid, a.atttypmod) as sql_type
    from information_schema.columns c
    join pg_class cl on cl.relname = c.table_name
    join pg_namespace n on n.oid = cl.relnamespace and n.nspname = 'door' and cl.relkind = 'r'
    join pg_attribute a on a.attrelid = cl.oid and a.attname = c.column_name and a.attnum > 0
    where c.table_schema = 'door'
    order by c.table_name, c.ordinal_position`);
  const sequences = await client.query(`
    select sequencename, start_value, min_value, max_value, increment_by, cycle, cache_size
    from pg_sequences where schemaname = 'door' order by sequencename`);
  const identitySequences = new Set((await client.query(`
    select pg_get_serial_sequence(format('door.%I', table_name), column_name) as seq
    from information_schema.columns where table_schema = 'door' and is_identity = 'YES'`)).rows
    .map((row) => String(row.seq || "").split(".").pop().replace(/"/g, ""))
    .filter(Boolean));
  const constraints = await client.query(`
    select conrelid::regclass::text as table_ref, conname, contype, pg_get_constraintdef(oid) as definition
    from pg_constraint
    where connamespace = 'door'::regnamespace and contype in ('p', 'u', 'c', 'f', 'x')
    order by case contype when 'p' then 0 when 'u' then 1 when 'c' then 2 when 'x' then 3 else 4 end,
             conrelid::regclass::text, conname`);
  const indexes = await client.query(`
    select pg_get_indexdef(i.indexrelid) as definition
    from pg_index i
    join pg_class c on c.oid = i.indexrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'door'
    order by c.relname`);
  const functions = await client.query(`
    select p.proname, pg_get_function_identity_arguments(p.oid) as args, pg_get_functiondef(p.oid) as definition
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'door' and p.prokind = 'f'
    order by p.proname`);

  const lines = [
    "-- Jollimo door schema baseline, generated from the production catalog.",
    "-- Regenerate with: node scripts/export-schema.mjs",
    "-- Apply once to an empty database, then run: node scripts/migrate.mjs --mark-all",
    "create schema if not exists door;",
    "",
  ];

  for (const sequence of sequences.rows.filter((row) => !identitySequences.has(row.sequencename))) {
    lines.push(`create sequence if not exists ${qualified(sequence.sequencename)} start with ${sequence.start_value} increment by ${sequence.increment_by} minvalue ${sequence.min_value} maxvalue ${sequence.max_value} cache ${sequence.cache_size}${sequence.cycle ? " cycle" : ""};`);
  }
  if (sequences.rows.length) lines.push("");

  const tables = new Map();
  for (const row of columns.rows) {
    if (!tables.has(row.table_name)) tables.set(row.table_name, []);
    tables.get(row.table_name).push(row);
  }
  for (const [table, rows] of tables) {
    lines.push(`create table if not exists ${qualified(table)} (`);
    lines.push(rows.map((row) => {
      let def = `${quoteIdent(row.column_name)} ${row.sql_type}`;
      if (row.is_identity === "YES") def += ` generated ${row.identity_generation === "ALWAYS" ? "always" : "by default"} as identity`;
      else if (row.is_generated === "ALWAYS") def += ` generated always as (${row.generation_expression}) stored`;
      else if (row.column_default != null) def += ` default ${row.column_default}`;
      if (row.is_nullable === "NO") def += " not null";
      return `  ${def}`;
    }).join(",\n"));
    lines.push(");", "");
  }

  for (const row of constraints.rows) {
    lines.push(`alter table ${qualified(row.table_ref.replace(/^door\./, "").replace(/^"|"$/g, ""))} add constraint ${quoteIdent(row.conname)} ${row.definition};`);
  }
  lines.push("");

  for (const row of indexes.rows) {
    const definition = row.definition.replace(/^CREATE (UNIQUE )?INDEX /, (match, unique) => `create ${unique ? "unique " : ""}index if not exists `);
    lines.push(`${definition};`);
  }
  lines.push("");

  for (const row of functions.rows) {
    lines.push(`-- function: ${row.proname}`);
    lines.push(`${row.definition.trim().replace(/;?$/, ";")}`);
    // Preserve per-function privileges: SECURITY DEFINER routines must not be
    // executable by PUBLIC just because the baseline recreated them.
    lines.push(`revoke all on function ${qualified(row.proname)}(${row.args}) from public;`);
    lines.push(`grant execute on function ${qualified(row.proname)}(${row.args}) to service_role;`, "");
  }

  lines.push(
    "create table if not exists door.schema_migrations (",
    "  version text primary key,",
    "  checksum text not null,",
    "  applied_at timestamptz not null default now()",
    ");",
    "",
    "grant usage on schema door to service_role;",
    "grant all on all tables in schema door to service_role;",
    "grant all on all sequences in schema door to service_role;",
    "grant all on all routines in schema door to service_role;",
    "revoke all on schema door from public;",
    "revoke all on all tables in schema door from public;",
    "notify pgrst, 'reload schema';",
    "",
  );

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, lines.join("\n"));
  console.log(JSON.stringify({ out: OUT, tables: tables.size, sequences: sequences.rows.length, constraints: constraints.rows.length, indexes: indexes.rows.length, functions: functions.rows.length }, null, 2));
});
