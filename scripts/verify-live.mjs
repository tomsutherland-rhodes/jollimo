#!/usr/bin/env node
/**
 * Verify a live Supabase project after supabase/schema.sql has been applied.
 *
 *   node scripts/verify-live.mjs https://<ref>.supabase.co <publishable-key>
 *
 * The publishable key is public by design - it ships to browsers - so it is safe to pass on the command line.
 * Never run this with a secret key: the checks are written for the anonymous caller, which is the only caller
 * whose view is decided by RLS.
 *
 * What it proves, and what it cannot:
 *
 *   a table answering [] to an anonymous caller  = the table exists AND row level security is doing its job
 *   a table answering with rows                 = RLS is NOT protecting it. This is the failure that matters
 *   a table answering 404                       = the schema did not apply, or applied under another schema
 *   every table answering 401                   = the key is wrong, not the database
 *
 * It does not test the app: that is /api/health and the smoke test in DEPLOY.md.
 */
const [url, key] = process.argv.slice(2);

if (!url || !key) {
  console.error("usage: node scripts/verify-live.mjs <https://ref.supabase.co> <publishable-key>");
  process.exit(2);
}
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url.replace(/\/$/, ""))) {
  console.error(`not a Supabase project url: ${url}`);
  process.exit(2);
}
if (/^sb_secret_|^service_role/.test(key)) {
  console.error("that looks like a secret key. This check is written for the publishable key.");
  process.exit(2);
}

const base = url.replace(/\/$/, "");

// Every table schema.sql creates. A missing one is a partial apply.
const TABLES = [
  "profiles",
  "events",
  "roles",
  "role_capabilities",
  "event_members",
  "member_roles",
  "responsibilities",
  "invitations",
  "activities",
  "billing_accounts",
  "stripe_events",
];

const headers = { apikey: key, authorization: `Bearer ${key}` };

async function call(path) {
  const res = await fetch(`${base}${path}`, { headers });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text.slice(0, 200);
  }
  return { status: res.status, body };
}

const results = [];
for (const table of TABLES) {
  let row;
  try {
    const { status, body } = await call(`/rest/v1/${table}?select=*&limit=1`);
    if (status === 404) row = { table, verdict: "FAIL", note: "404 - not in the API: schema not applied, or the table is not exposed" };
    else if (status === 401 || status === 403) row = { table, verdict: "KEY", note: `key rejected (${status})` };
    else if (status !== 200) row = { table, verdict: "FAIL", note: `HTTP ${status} ${JSON.stringify(body).slice(0, 80)}` };
    else if (Array.isArray(body) && body.length === 0) row = { table, verdict: "ok", note: "empty, as RLS should make it" };
    else if (Array.isArray(body)) row = { table, verdict: "LEAK", note: `anonymous caller can read ${body.length} row(s)` };
    else row = { table, verdict: "FAIL", note: `unexpected body ${JSON.stringify(body).slice(0, 80)}` };
  } catch (error) {
    row = { table, verdict: "FAIL", note: `unreachable: ${error.message}` };
  }
  results.push(row);
}

let auth = { status: 0, body: null };
try {
  auth = await call("/auth/v1/settings");
} catch {
  auth = { status: 0, body: null };
}

const width = Math.max(...TABLES.map((t) => t.length));
for (const r of results) {
  console.log(`  ${r.table.padEnd(width)}  ${r.verdict.padEnd(4)}  ${r.note}`);
}

const providers = auth.body?.external?.email === true || auth.body?.external?.google === true
  ? Object.entries(auth.body.external).filter(([, on]) => on).map(([name]) => name).join(", ")
  : "unknown";

console.log("");
console.log(`  auth settings   ${auth.status === 200 ? `reachable - providers: ${providers}` : `not reachable (${auth.status})`}`);

// PostgREST is informative if you read it the right way round: a table that does not exist answers 404 whoever
// you are, and a table that does exist answers 401 when the caller is not accepted. So 404s mean "missing
// table" and 401s mean "this table is there, but not for you" - two different problems, reported separately.
const leaks = results.filter((r) => r.verdict === "LEAK");
const missing = results.filter((r) => r.verdict === "FAIL" && /404/.test(r.note));
const keyRejected = results.filter((r) => r.verdict === "KEY");
const odd = results.filter((r) => r.verdict === "FAIL" && !/404/.test(r.note));

let problems = 0;

if (leaks.length) {
  problems++;
  console.log("");
  console.log(`  STOP: ${leaks.length} table(s) are readable by an anonymous caller. Do not put real data in this project.`);
}
if (missing.length) {
  problems++;
  console.log("");
  console.log(`  ${missing.length} table(s) do not exist: supabase/schema.sql has not been applied in full.`);
}
if (keyRejected.length) {
  problems++;
  console.log("");
  console.log(`  ${keyRejected.length} table(s) exist but refused this key. Check Project Settings -> API Keys, and that`);
  console.log("  this is the publishable key (sb_publishable_...), not a secret or a stale one from another project.");
}
if (odd.length) {
  problems++;
  console.log("");
  console.log(`  ${odd.length} check(s) failed for a reason that is neither RLS, a missing table nor the key - see above.`);
}

if (problems) {
  process.exit(1);
}

console.log("");
console.log(`  All ${results.length} tables exist, and every one refuses an anonymous read.`);
process.exit(0);

