// Backfill stable unit keys for existing assignments where the title maps to
// exactly one catalogue unit. Ambiguous/removed titles stay null and keep the
// legacy exact-title matching. Dry-run by default; --apply writes.
import { CATALOGUE } from "../lib/catalogue.mjs";
import { withProductionClient } from "./pg-pooler.mjs";

const apply = process.argv.includes("--apply");
const books = new Map(CATALOGUE.map((book) => [book.slug, book]));
await withProductionClient(async (client) => {
  const rows = (await client.query("select id, book, unit from door.assignments where unit_key is null")).rows;
  const updates = [];
  for (const row of rows) {
    const work = books.get(row.book);
    if (!work) continue;
    const matches = work.units.filter((unit) => unit.title === row.unit);
    if (matches.length !== 1) continue;
    const unit = matches[0];
    const ordinal = unit.index || work.units.indexOf(unit) + 1;
    updates.push({ id: row.id, unitKey: `${row.book}::${ordinal}` });
  }
  console.log(JSON.stringify({ assignmentsMissingKey: rows.length, backfillable: updates.length, apply }, null, 2));
  if (!apply) return;
  for (const item of updates) {
    await client.query("update door.assignments set unit_key = $1 where id = $2 and unit_key is null", [item.unitKey, item.id]);
  }
  const after = await client.query("select count(*) filter (where unit_key is null)::int as missing, count(*)::int as total from door.assignments");
  console.log(JSON.stringify(after.rows[0]));
});
