// Apply the additive email-front-door migration to the live database.
// Safe to run more than once: every statement is IF NOT EXISTS.
import { readFileSync } from "node:fs";
import pg from "pg";

const env = readFileSync("C:/Users/south/.dsh/secrets/jollimo-production-db.env", "utf8");
const direct = env.split(/\r?\n/).find((line) => line.startsWith("SUPABASE_DB_URL=")).split("=").slice(1).join("=");
const password = direct.split("postgres:")[1].split("@")[0];
const url = `postgresql://postgres.zpfrpugmwmlfehalzhgf:${password}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`;

const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20000, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  const sql = readFileSync(new URL("./migrations/2026-12-28-email-front-door.sql", import.meta.url), "utf8");
  await client.query(sql);
  const columns = await client.query(
    "select table_name, column_name, data_type from information_schema.columns where table_schema='door' and table_name in ('accounts','seat_tokens') and column_name in ('email','email_verified_at','kind','pending_password_hash') order by table_name, column_name",
  );
  console.log("email front door migration applied:");
  for (const row of columns.rows) console.log(`  ${row.table_name}.${row.column_name} (${row.data_type})`);
} finally {
  await client.end();
}
