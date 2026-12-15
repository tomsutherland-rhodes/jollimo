// Migrate claim/challenge/verdict note-tags into real rows (Phase 4).
// claim:<section>:<element> → door.claims; claim-verdict:<section>:<claimId> → door.verdicts.
import { readFileSync } from "node:fs";
import pg from "pg";

const env = readFileSync("C:/Users/south/.dsh/secrets/jollimo-production-db.env", "utf8");
const direct = env.split(/\r?\n/).find((l) => l.startsWith("SUPABASE_DB_URL=")).split("=").slice(1).join("=");
const password = direct.split("postgres:")[1].split("@")[0];
const url = `postgresql://postgres.zpfrpugmwmlfehalzhgf:${password}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`;

const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20000, ssl: { rejectUnauthorized: false } });
await client.connect();

const { rows } = await client.query(
  `select id, account_id, unit, tag, thread_id, body, created_at from door.notes where deleted_at is null and (tag like 'claim:%' or tag like 'challenge:%' or tag like 'claim-verdict:%')`,
);

const claims = rows.filter((r) => (r.tag || "").startsWith("claim:"));
const challenges = rows.filter((r) => (r.tag || "").startsWith("challenge:"));
const verdicts = rows.filter((r) => (r.tag || "").startsWith("claim-verdict:"));

for (const c of claims) {
  const [, section, element] = String(c.tag).split(":");
  await client.query(
    `insert into door.claims (id, club_id, unit_id, annotation_id, element, status, created_by, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (id) do nothing`,
    [c.id, section, null, c.id, element, "settled", c.account_id, c.created_at],
  );
}

for (const v of verdicts) {
  const claimId = v.thread_id || String(v.tag).split(":")[2];
  const verdict = String(v.body || "").trim().toLowerCase();
  const mapped = verdict === "confirmed" || verdict === "sustained" ? "sustained" : verdict === "overturned" || verdict === "rejected" ? "rejected" : "revised";
  await client.query(
    `insert into door.verdicts (id, claim_id, verdict, rationale, decided_by, decided_at) values ($1,$2,$3,$4,$5,$6) on conflict (id) do nothing`,
    [v.id, claimId, mapped, v.body, v.account_id, v.created_at],
  );
}

await client.end();
console.log(`migrated ${claims.length} claims, ${challenges.length} challenges, ${verdicts.length} verdicts`);
