// Additive live-DB migration (ONTOLOGY-V2.md Phase 3/4).
// Adds selector columns to notes and creates claims/challenges/verdicts.
// Idempotent (IF NOT EXISTS). No DROP, no data modification.
import { readFileSync } from "node:fs";
import pg from "pg";

const env = readFileSync("C:/Users/south/.dsh/secrets/jollimo-production-db.env", "utf8");
const direct = env.split(/\r?\n/).find((l) => l.startsWith("SUPABASE_DB_URL=")).split("=").slice(1).join("=");
const password = direct.split("postgres:")[1].split("@")[0];
const url = `postgresql://postgres.zpfrpugmwmlfehalzhgf:${password}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`;

const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20000, ssl: { rejectUnauthorized: false } });
await client.connect();

const ddl = [
  `ALTER TABLE door.notes ADD COLUMN IF NOT EXISTS prefix text`,
  `ALTER TABLE door.notes ADD COLUMN IF NOT EXISTS suffix text`,
  `ALTER TABLE door.notes ADD COLUMN IF NOT EXISTS unit_id text`,
  `CREATE TABLE IF NOT EXISTS door.claims (
    id text PRIMARY KEY,
    club_id uuid,
    assignment_id text,
    publication_id text,
    unit_id text,
    annotation_id text,
    element text NOT NULL,
    status text NOT NULL DEFAULT 'provisional',
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    settled_at timestamptz
  )`,
  `CREATE TABLE IF NOT EXISTS door.challenges (
    id text PRIMARY KEY,
    claim_id text NOT NULL,
    account_id uuid,
    argument text,
    evidence_id text,
    status text NOT NULL DEFAULT 'open',
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS door.verdicts (
    id text PRIMARY KEY,
    claim_id text NOT NULL,
    verdict text NOT NULL,
    rationale text,
    decided_by uuid,
    decided_at timestamptz NOT NULL DEFAULT now()
  )`,
];

for (const sql of ddl) {
  await client.query(sql);
  console.log("ok:", sql.split(" ").slice(0, 4).join(" ") + " …");
}
await client.end();
console.log("migration complete");
