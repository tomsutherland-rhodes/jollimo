// Apply the additive paste-origin metadata migration to the live database.
// Safe to run more than once: the column is added only if missing and the check is replaced.
import { readFileSync } from "node:fs";
import pg from "pg";

const env = readFileSync("C:/Users/south/.dsh/secrets/jollimo-production-db.env", "utf8");
const direct = env.split(/\r?\n/).find((line) => line.startsWith("SUPABASE_DB_URL=")).split("=").slice(1).join("=");
const password = direct.split("postgres:")[1].split("@")[0];
const url = `postgresql://postgres.zpfrpugmwmlfehalzhgf:${password}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`;

const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20000, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  const sql = readFileSync(new URL("./migrations/2026-12-29-note-paste-meta.sql", import.meta.url), "utf8");
  await client.query(sql);
  const column = await client.query(
    "select table_name, column_name, data_type from information_schema.columns where table_schema='door' and table_name='notes' and column_name='paste_meta'",
  );
  if (column.rowCount !== 1) throw new Error("paste_meta column was not created");
  console.log("paste-origin migration applied:", JSON.stringify(column.rows[0]));
} finally {
  await client.end();
}
