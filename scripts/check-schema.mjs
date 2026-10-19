/* Does the database have the columns the app writes?
 *
 *   npm run check:schema
 *
 * The Supabase SQL editor answers "Success. No rows returned" for ANY ddl — and for any statement
 * whose WHERE clause matched nothing. It cannot tell you whether a migration took. This asks
 * PostgREST to select the columns instead: a column that is not there is an error, and a column that
 * is there is a result.
 *
 * The list below is the columns this app actually reads and writes. It is not every column on the
 * tables — the deleted product left a dozen per table and none of them are read. Add to the list
 * when the app starts using something new; that is the whole of keeping it current.
 *
 * Read-only. It selects, and it writes nothing.
 */
import { createClient } from "@supabase/supabase-js";

/** table -> the columns the app needs. */
const NEEDED = {
  accounts: ["id", "email", "name", "is_admin", "created_at"],
  events: [
    // What every event has always had.
    "id",
    "account_id",
    "name",
    "type",
    "date",
    "end_date",
    "headcount",
    "currency",
    "data",
    "public_token",
    "created_at",
    // 0033 and 0034.
    "audience",
    "undo_point",
    // 0035: the fee and the concurrency token.
    "rev",
    "paid_at",
    "fee_cents",
    "fee_currency",
    "fee_session",
    // 0036 and 0037: how the tickets work, and whether there are any.
    "seated",
    "pass_fee_on",
    "ticketed",
  ],
};

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed. Run: npm run check:schema");
  process.exit(2);
}

const sb = createClient(url, key, { auth: { persistSession: false } });
let bad = 0;

for (const [table, columns] of Object.entries(NEEDED)) {
  const { error } = await sb.from(table).select(columns.join(", ")).limit(1);
  if (error) {
    bad++;
    console.log(`MISSING  ${table}  — ${error.message}`);
    console.log(`         the app cannot read or write ${table} until this is fixed`);
    continue;
  }
  const rows = await sb.from(table).select("*", { count: "exact", head: true });
  console.log(`ok       ${table}  ${columns.length} columns present, ${rows.count ?? "?"} rows`);
}

console.log("");
if (bad) {
  console.log(`${bad} table${bad === 1 ? "" : "s"} not ready. The migration that adds the missing columns has not been applied.`);
  process.exit(1);
}
console.log("Every column the app writes is on the database.");
