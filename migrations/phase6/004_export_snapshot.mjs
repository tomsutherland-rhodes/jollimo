#!/usr/bin/env node
// Read-only source snapshot for the phase 6 domain migration rehearsal.
//
//   PHASE6_SOURCE_DATABASE_URL=postgresql://... \
//     node migrations/phase6/004_export_snapshot.mjs --out <temp-file.json>
//
// The snapshot contains reader data, so write it to a private temporary path and
// never commit it. Authentication secrets (password_hash, code_sealed) are
// intentionally omitted; authentication remains in the existing infrastructure.

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const arg = (name, fallback = null) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
};

const out = arg("--out");
if (!out) throw new Error("--out <path> is required");
const url = process.env.PHASE6_SOURCE_DATABASE_URL;
if (!url) throw new Error("PHASE6_SOURCE_DATABASE_URL is required");

const tables = {
  accounts: "id,identifier,role,pen_name,provenance,active,created_at,archived_at,archived_by,outside_consent_by,is_operator,banned_at,ban_reason,banned_by",
  sections: "*",
  section_memberships: "*",
  clubs: "*",
  club_members: "*",
  assignments: "*",
  claims: "*",
  challenges: "*",
  verdicts: "*",
  notes: "*",
  reading: "*",
  standing: "*",
  flags: "*",
  reviews: "*",
  notifications: "*",
  messages: "*",
  chat_messages: "*",
  handouts: "*",
  club_texts: "*",
  game_content: "*",
  leaf_requirements: "*",
  intertext_links: "*",
  atlas_attention: "*",
  atlas_clearances: "*",
  definitions: "*",
  definition_votes: "*",
  votes: "*",
  lifts: "*",
  traces: "*",
  structure_marks: "*",
  events: "*",
};

const { default: pg } = await import("pg");
const client = new pg.Client({
  connectionString: url,
  connectionTimeoutMillis: 20000,
  ssl: { rejectUnauthorized: false },
});
await client.connect();
try {
  await client.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
  const snapshot = { _meta: { generated_at: new Date().toISOString(), source_schema: "door" }, tables: {} };
  for (const [table, columns] of Object.entries(tables)) {
    const result = await client.query(`SELECT ${columns} FROM door.${table}`);
    snapshot.tables[table] = result.rows;
    console.log(`${table}: ${result.rows.length}`);
  }
  writeFileSync(resolve(out), JSON.stringify(snapshot));
  console.log(`snapshot written: ${resolve(out)}`);
} finally {
  await client.end();
}
