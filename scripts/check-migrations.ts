import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

// Proves the new columns exist by actually selecting them. PostgREST rejects an unknown
// column outright, so a clean read is proof. Run with: npx tsx scripts/check-migrations.ts

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
  if (!m) continue;
  const v = m[2].replace(/^["']|["']$/g, "");
  if (!process.env[m[1]]) process.env[m[1]] = v;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("no Supabase url or service key in .env.local");

const db = createClient(url, key, { auth: { persistSession: false } });

let failed = 0;

async function checkColumns(label: string, table: string, columns: string) {
  const { error } = await db.from(table).select(columns).limit(1);
  if (error) {
    failed++;
    console.log(`  FAIL  ${label}: ${error.message}`);
  } else {
    console.log(`  pass  ${label}`);
  }
}

async function main() {
  await checkColumns("messages.provider_id exists (bounce matching)", "messages", "id,provider_id");
  await checkColumns("events.rsvp_by exists (reply-by date)", "events", "id,rsvp_by");
  await checkColumns("events.start_time exists (start time)", "events", "id,start_time");

  // The existing events must still read cleanly with the new nullable columns present,
  // and money must be untouched, since nothing here rewrites a value.
  const { data: events, error: eErr } = await db
    .from("events")
    .select("id,name,rsvp_by,start_time,currency")
    .order("date");
  if (eErr) {
    failed++;
    console.log(`  FAIL  reading events: ${eErr.message}`);
  } else {
    console.log(`\n  events: ${events?.length ?? 0}`);
    for (const e of events ?? []) {
      const bits = [
        e.rsvp_by ? `reply by ${e.rsvp_by}` : "no reply-by set",
        e.start_time ? `starts ${e.start_time}` : "no start time set",
      ];
      console.log(`    ${e.name} (${e.currency}) - ${bits.join(", ")}`);
    }
  }

  const { count: lineCount, error: lErr } = await db
    .from("money_lines")
    .select("id", { count: "exact", head: true });
  if (lErr) {
    failed++;
    console.log(`  FAIL  counting money_lines: ${lErr.message}`);
  } else {
    console.log(`\n  money_lines still readable: ${lineCount}`);
  }

  const { data: brief, error: bErr } = await db
    .from("messages")
    .select("id,to_email,status,provider_id")
    .eq("kind", "brief")
    .order("created_at", { ascending: false })
    .limit(3);
  if (bErr) {
    failed++;
    console.log(`  FAIL  reading briefs: ${bErr.message}`);
  } else {
    console.log("  recent briefs (provider_id is null on anything sent before the migration):");
    for (const m of brief ?? []) console.log(`    ${m.to_email} - ${m.status} - provider ${m.provider_id ?? "none"}`);
  }

  console.log(failed === 0 ? "\nall good" : `\n${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main();