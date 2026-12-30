// Apply the versioned SQL migrations in scripts/migrations against door.
// Usage: node scripts/migrate.mjs [--status|--mark-all]
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { withProductionClient } from "./pg-pooler.mjs";

const DIR = "scripts/migrations";
const statusOnly = process.argv.includes("--status");
const markAll = process.argv.includes("--mark-all");
const files = readdirSync(DIR).filter((name) => name.endsWith(".sql")).sort();
const checksum = (value) => createHash("sha256").update(value).digest("hex");

await withProductionClient(async (client) => {
  await client.query("create table if not exists door.schema_migrations (version text primary key, checksum text not null, applied_at timestamptz not null default now())");
  const applied = new Map((await client.query("select version, checksum from door.schema_migrations")).rows.map((row) => [row.version, row.checksum]));
  const pending = files.filter((file) => !applied.has(file));
  if (statusOnly) {
    console.log(JSON.stringify({ applied: applied.size, pending, changed: files.filter((file) => applied.has(file) && applied.get(file) !== checksum(readFileSync(`${DIR}/${file}`, "utf8"))) }, null, 2));
    return;
  }
  if (markAll) {
    for (const file of files) {
      await client.query("insert into door.schema_migrations (version, checksum) values ($1, $2) on conflict (version) do update set checksum = excluded.checksum", [file, checksum(readFileSync(`${DIR}/${file}`, "utf8"))]);
    }
    console.log(JSON.stringify({ marked: files.length, note: "All current migration files recorded as applied." }, null, 2));
    return;
  }
  for (const file of files) {
    const sql = readFileSync(`${DIR}/${file}`, "utf8");
    const sum = checksum(sql);
    if (applied.get(file) === sum) continue;
    if (applied.has(file)) throw new Error(`${file} changed after it was applied; create a new migration instead.`);
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("insert into door.schema_migrations (version, checksum) values ($1, $2)", [file, sum]);
      await client.query("commit");
      console.log("applied", file);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
});
