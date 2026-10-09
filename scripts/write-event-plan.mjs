/* Write a plan into an event row — the hand behind scripts/<plan>.json.
 *
 *   node --env-file-if-exists=.env.local scripts/write-event-plan.mjs scripts/christmas-plan.json <eventId> [--dry]
 *
 * It does what the editor's savePlan() does — data, and the row fields the plan settles — and
 * nothing else: the event's name, owner, place and currency are not the plan's to change.
 *
 * The end date is derived, not asked: the plan's day count and the event's first day are the
 * same fact told twice, and this is where they are made to agree. The headcount is the roster's
 * length, for the same reason.
 *
 * The row as it stands is backed up to .data/ before anything is written, so a mistake here is
 * reversible the same way the October cleanup was.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const positional = args.filter((a) => !a.startsWith("--"));
const [planPath, eventId] = positional;

if (!planPath || !eventId) {
  console.error("usage: node --env-file-if-exists=.env.local scripts/write-event-plan.mjs <plan.json> <eventId> [--dry]");
  process.exit(2);
}

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed.");
  process.exit(2);
}

const plan = JSON.parse(readFileSync(planPath, "utf8"));
const dayCount = Array.isArray(plan.days) ? plan.days.length : 0;
if (!dayCount) {
  console.error("The plan has no days; there is nothing to write.");
  process.exit(2);
}

/** The last day, inclusive: the first day plus the days after it. */
function endDateFor(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days - 1);
  return d.toISOString().slice(0, 10);
}

const sb = createClient(url, key, { auth: { persistSession: false } });

const { data: row, error } = await sb
  .from("events")
  .select("id, name, type, date, end_date, headcount, data")
  .eq("id", eventId)
  .single();
if (error || !row) {
  console.error(`No event with id ${eventId}: ${error?.message ?? "nothing came back"}`);
  process.exit(1);
}
if (row.type !== "travel") {
  console.error(`"${row.name}" is a ${row.type} event, and this writes travel plans.`);
  process.exit(1);
}

const endDate = endDateFor(row.date, dayCount);
const headcount = Array.isArray(plan.participants) && plan.participants.length ? plan.participants.length : row.headcount;

const blocks = plan.days.reduce((n, d) => n + (Array.isArray(d.items) ? d.items.length : 0), 0);

console.log(`event      ${row.name}  (${row.id})`);
console.log(`date       ${row.date}, end_date ${row.end_date ?? "(none)"} -> ${endDate}`);
console.log(`headcount  ${row.headcount} -> ${headcount}`);
console.log(`plan       ${dayCount} days, ${blocks} blocks, ${plan.pool?.length ?? 0} in the tray, ${plan.participants?.length ?? "?"} people`);

// The row as it stands, kept the way the October cleanup kept what it removed.
mkdirSync(".data", { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupPath = `.data/event-${eventId}-before-plan-write-${stamp}.json`;
writeFileSync(backupPath, JSON.stringify(row, null, 2));
console.log(`backup     ${backupPath}`);

if (dry) {
  console.log("\ndry run — nothing written.");
  process.exit(0);
}

const { error: writeError } = await sb
  .from("events")
  .update({ data: plan, end_date: endDate, headcount })
  .eq("id", eventId);
if (writeError) {
  console.error(`The write failed: ${writeError.message}`);
  console.error(`The row is unchanged, and the backup is at ${backupPath}.`);
  process.exit(1);
}

const { data: back } = await sb
  .from("events")
  .select("name, date, end_date, headcount, data")
  .eq("id", eventId)
  .single();

const written = back?.data ?? {};
console.log(`\nwritten    ${back?.name}: ${back?.date} -> ${back?.end_date}, ${back?.headcount} people, ${written.days?.length ?? "?"} days on the plan.`);
