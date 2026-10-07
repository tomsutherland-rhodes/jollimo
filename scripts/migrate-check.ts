// Is every migration in supabase/migrations on the database, and did the one with data in it do what
// it says?
//
//   npm run migrate:check
//
// The SQL editor answers "Success. No rows returned" for any DDL and for any statement whose WHERE
// clause matched nothing, so it cannot tell a migration that worked from one that quietly did nothing.
// This asks the database instead.
//
// What it expects is read out of the migration files themselves, not from a list somebody remembered
// to update: every table they create, every column they add, every rename they make, and the type each
// column was declared as. That is the whole point - the check cannot go stale while the files are the
// thing being read. PostgREST refuses an unknown column outright, so a clean select is proof.
//
// READ ONLY. It writes nothing and runs nothing. A migration still goes in by hand in the Supabase SQL
// editor, because PostgREST cannot execute DDL and no Postgres connection string is configured here.
import { readFileSync, readdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
  if (!m) continue;
  if (!process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!url || !key) {
  console.log(
    [
      "",
      "No database to check. This reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from",
      ".env.local, and with neither set the app is running on this machine's own JSON file - which has",
      "no schema to be behind, so there is nothing here to say.",
      "",
    ].join("\n"),
  );
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });

// ─── what the migration files say should be there ───────────────
const DIR = "supabase/migrations";

interface Column {
  file: string;
  table: string;
  column: string;
  type: string;
}

const tables: { file: string; table: string }[] = [];
const columns: Column[] = [];
const renames: { file: string; table: string; from: string; to: string }[] = [];

for (const file of readdirSync(DIR).filter((n) => n.endsWith(".sql")).sort()) {
  // Comments out first: several files explain themselves at length, and a sentence about a column is
  // not a column.
  const sql = readFileSync(`${DIR}/${file}`, "utf8").replace(/--[^\n]*/g, " ");
  const at = file.slice(0, 4);

  for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?"?(\w+)"?/gi)) {
    tables.push({ file: at, table: m[1] });
  }
  for (const m of sql.matchAll(/alter\s+table\s+"?(\w+)"?\s+add\s+column\s+(?:if\s+not\s+exists\s+)?"?(\w+)"?\s+([a-z]+(?:\s*\([^)]*\))?(?:\[\])?)/gi)) {
    columns.push({ file: at, table: m[1], column: m[2], type: m[3].trim().toLowerCase() });
  }
  for (const m of sql.matchAll(/alter\s+table\s+"?(\w+)"?\s+rename\s+column\s+"?(\w+)"?\s+to\s+"?(\w+)"?/gi)) {
    renames.push({ file: at, table: m[1], from: m[2], to: m[3] });
  }
}

// ─── asking the database ────────────────────────────────────────
// The probe is one select of the thing itself. An unknown table or column is refused, and the refusal
// is the answer; anything else that goes wrong is reported as itself rather than as a missing column.
async function probe(table: string, column = "*") {
  const { error } = await db.from(table).select(column === "*" ? "*" : `id,${column}`).limit(1);
  if (error) return { there: false, why: error.message };
  return { there: true, why: "" };
}

async function rowsWith(table: string, column: string) {
  const { count } = await db.from(table).select("id", { count: "exact", head: true }).not(column, "is", null);
  return count ?? 0;
}

async function rowCount(table: string) {
  const { count } = await db.from(table).select("id", { count: "exact", head: true });
  return count ?? 0;
}

function say(label: string, value: unknown) {
  console.log(`  ${label.padEnd(42)} ${value}`);
}

async function main() {
  const problems: string[] = [];

  console.log(`\n=== the tables the migrations create ===`);
  const tableProbes = await Promise.all(tables.map(async (t) => ({ ...t, ...(await probe(t.table)) })));
  for (const t of tableProbes) {
    const rows = t.there ? await rowCount(t.table) : 0;
    say(`${t.file}  ${t.table}`, t.there ? `there  (${rows} rows)` : `MISSING  ${t.why}`);
    if (!t.there) problems.push(`${t.file} table ${t.table} is not there`);
  }

  console.log(`\n=== the columns they add (${columns.length} of them) ===`);
  const columnProbes = await Promise.all(
    columns.map(async (c) => ({ ...c, ...(await probe(c.table, c.column)) })),
  );
  for (const c of columnProbes) {
    if (!c.there) {
      say(`${c.file}  ${c.table}.${c.column}`, `MISSING  ${c.why}`);
      problems.push(`${c.file} ${c.table}.${c.column} is not there`);
      continue;
    }
    const set = await rowsWith(c.table, c.column);
    say(`${c.file}  ${c.table}.${c.column}`, `there  ${c.type}  ${set} with a value`);
  }

  // A rename is two facts, and the interesting one is that the old name is gone: a file that ran
  // halfway would leave the app reading a column nobody writes any more.
  if (renames.length) {
    console.log(`\n=== the renames ===`);
    for (const r of renames) {
      const to = await probe(r.table, r.to);
      const from = await probe(r.table, r.from);
      say(`${r.file}  ${r.table}.${r.from} -> ${r.to}`, to.there && !from.there ? "done" : to.there ? "the new one is there, and the old one still is too" : `MISSING  ${to.why}`);
      if (!to.there || from.there) problems.push(`${r.file} rename ${r.table}.${r.from} -> ${r.to} is not finished`);
    }
  }

  // ─── the types the code reads as more than text ───────────────
  // A column that arrives as text where the code expects jsonb does not throw: Array.isArray fails and
  // the value reads as empty, so a save appears to work and is not there. PostgREST publishes what the
  // database thinks each column is, so this is asked rather than hoped.
  const spec = await fetch(`${url}/rest/v1/`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" });
  if (spec.ok) {
    const doc = (await spec.json()) as { definitions?: Record<string, { properties?: Record<string, { format?: string; type?: string }> }> };
    const jsonb = columns.filter((c) => c.type === "jsonb");
    if (jsonb.length) {
      console.log(`\n=== the jsonb columns, which the code reads as arrays ===`);
      for (const c of jsonb) {
        const live = doc.definitions?.[c.table]?.properties?.[c.column];
        const format = live?.format ?? live?.type ?? "not in the schema";
        say(`${c.table}.${c.column}`, format === "jsonb" ? "jsonb" : `WRONG - ${format}`);
        if (format !== "jsonb") problems.push(`${c.table}.${c.column} is ${format}, not jsonb`);
      }
    }
  }

  // ─── the one migration with data in it ────────────────────────
  // 0029 rewrote Jollimo's fee lines from the converted figure they were stamped with to the S$50 they
  // are actually charged in. A yuan event's fee line read Y260 for a S$50 charge. DDL success says
  // nothing about an UPDATE, so this counts the rows.
  const { data: lines, error: lErr } = await db
    .from("money_lines")
    .select("title,currency,budget,promised,is_fee");
  if (lErr) {
    console.log(`\n  money_lines could not be read: ${lErr.message}`);
    problems.push("money_lines could not be read");
  } else {
    const fees = (lines ?? []).filter((l) => l.is_fee);
    const others = (lines ?? []).filter((l) => !l.is_fee);
    const charged = fees.filter((l) => Number(l.budget) > 0);
    const waived = fees.filter((l) => Number(l.budget) === 0);
    console.log(`\n=== what 0029 was for: the fee line says the S$50 it is charged in ===`);
    say("fee lines", `${fees.length}  (${charged.length} charged, ${waived.length} waived)`);
    const untagged = fees.filter((l) => l.currency !== "SGD");
    const wrong = charged.filter((l) => Number(l.budget) !== 50 || Number(l.promised) !== 50);
    const moved = waived.filter((l) => Number(l.budget) !== 0 || Number(l.promised) !== 0);
    const touched = others.filter((l) => l.currency != null);
    say("every one tagged SGD", untagged.length === 0 ? "yes" : `NO - ${untagged.length} are not`);
    say("every charged one is 50", wrong.length === 0 ? "yes" : `NO - ${wrong.length} are not`);
    say("a waived fee is still 0", moved.length === 0 ? "yes" : `NO - ${moved.length} changed`);
    say("no other line was touched", touched.length === 0 ? "yes" : `NO - ${touched.length} carry a currency`);
    for (const l of charged.slice(0, 3)) say(`  ${l.title}`, `${l.currency} ${l.budget} (agreed ${l.promised})`);
    if (untagged.length) problems.push(`${untagged.length} fee lines are not tagged SGD`);
    if (wrong.length) problems.push(`${wrong.length} charged fee lines are not 50`);
    if (moved.length) problems.push(`${moved.length} waived fee lines changed`);
    if (touched.length) problems.push(`${touched.length} lines that are not the fee carry a currency`);
  }

  const newest = readdirSync(DIR).filter((n) => n.endsWith(".sql")).sort().at(-1) ?? "";
  console.log("");
  if (problems.length === 0) {
    console.log(`${columns.length} columns, ${tables.length} tables and ${renames.length} rename(s) from ${readdirSync(DIR).filter((n) => n.endsWith(".sql")).length} files are all on the database.`);
    console.log(`The newest is ${newest}. Nothing to run.`);
  } else {
    console.log(`${problems.length} problem(s):`);
    for (const p of problems) console.log(`  ${p}`);
    console.log("");
    console.log(`Run the missing file(s) in the Supabase SQL editor, oldest first, then this again.`);
  }
  process.exit(problems.length === 0 ? 0 : 1);
}

main();
