// Backfill live notes with selector fields (Phase 3).
// For every live note: resolve unit_id + text_hash from the registry, and
// derive best-effort prefix/suffix from the unit text around the quote.
// Writes only the newly added columns; never touches quote/body/tag/offsets.
import { readFileSync } from "node:fs";
import pg from "pg";
import { resolveUnit, unitById } from "../lib/registry.mjs";

const books = JSON.parse(readFileSync("rebuild-src/src/data/books.json", "utf8"));
const textByKey = new Map();
for (const b of books) for (const u of b.units) textByKey.set(`${b.slug}::${u.index}`, u.text || "");

const env = readFileSync("C:/Users/south/.dsh/secrets/jollimo-production-db.env", "utf8");
const direct = env.split(/\r?\n/).find((l) => l.startsWith("SUPABASE_DB_URL=")).split("=").slice(1).join("=");
const password = direct.split("postgres:")[1].split("@")[0];
const url = `postgresql://postgres.zpfrpugmwmlfehalzhgf:${password}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`;

const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20000, ssl: { rejectUnauthorized: false } });
await client.connect();

const { rows } = await client.query(`select id, unit, quote from door.notes where deleted_at is null`);

let updated = 0;
let skipped = 0;
for (const note of rows) {
  const unitId = resolveUnit(note.unit);
  if (!unitId) { skipped++; continue; }
  const unit = unitById.get(unitId);
  const text = textByKey.get(unit.legacy_key) || "";
  let prefix = "";
  let suffix = "";
  const needle = String(note.quote || "").slice(0, 30);
  if (needle && text) {
    const pos = text.indexOf(needle);
    if (pos >= 0) {
      prefix = text.slice(Math.max(0, pos - 40), pos).trim();
      suffix = text.slice(pos + needle.length, pos + needle.length + 40).trim();
    }
  }
  await client.query(
    `update door.notes set unit_id=$1, text_hash=$2, prefix=$3, suffix=$4 where id=$5`,
    [unitId, unit.text_hash || null, prefix || null, suffix || null, note.id],
  );
  updated++;
}

await client.end();
console.log(`backfilled ${updated} notes; skipped ${skipped} (unresolvable unit)`);
