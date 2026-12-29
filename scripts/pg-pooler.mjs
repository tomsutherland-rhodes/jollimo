// Direct Supabase database hosts are not reachable on this machine's IPv6 route.
// All maintenance scripts share the session-mode pooler URL instead. Credentials
// are read from the operator's secret file and are never printed.
import { readFileSync } from "node:fs";
import pg from "pg";

export function productionDatabaseUrl() {
  const env = readFileSync("C:/Users/south/.dsh/secrets/jollimo-production-db.env", "utf8");
  const direct = env
    .split(/\r?\n/)
    .find((line) => line.startsWith("SUPABASE_DB_URL="))
    ?.split("=")
    .slice(1)
    .join("=");
  if (!direct) throw new Error("SUPABASE_DB_URL is not configured");
  const password = direct.split("postgres:")[1]?.split("@")[0];
  if (!password) throw new Error("Production database password could not be read");
  return `postgresql://postgres.zpfrpugmwmlfehalzhgf:${password}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`;
}

export async function withProductionClient(work) {
  const client = new pg.Client({
    connectionString: productionDatabaseUrl(),
    connectionTimeoutMillis: 20000,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}
