// Backfill stable unit keys for existing assignments where the title maps to
// exactly one catalogue unit. Ambiguous/removed titles stay null and keep the
// legacy exact-title matching. Dry-run by default; --apply writes.
import { CATALOGUE } from "../lib/catalogue.mjs";
import { withProductionClient } from "./pg-pooler.mjs";

const apply = process.argv.includes("--apply");
const books = new Map(CATALOGUE.map((book) => [book.slug, book]));
// Titles that were renamed or shortened in the catalogue but whose position is
// unambiguous. Stable ordinals let existing class readings keep their credit.
const ALIASES = { "midsummer::Act I": "midsummer::1" };
await withProductionClient(async (client) => {
  const rows = (await client.query("select id, book, unit, archived from door.assignments where unit_key is null")).rows;
  const updates = [];
  const archive = [];
  for (const row of rows) {
    const work = books.get(row.book);
    if (!work) {
      // A target that no longer exists on the shelf cannot be completed.
      if (!row.archived) archive.push(row.id);
      continue;
    }
    if (ALIASES[`${row.book}::${row.unit}`]) {
      updates.push({ id: row.id, unitKey: ALIASES[`${row.book}::${row.unit}`] });
      continue;
    }
    const matches = work.units.filter((unit) => unit.title === row.unit);
    if (matches.length !== 1) continue;
    const unit = matches[0];
    const ordinal = unit.index || work.units.indexOf(unit) + 1;
    updates.push({ id: row.id, unitKey: `${row.book}::${ordinal}` });
  }
  console.log(JSON.stringify({ assignmentsMissingKey: rows.length, backfillable: updates.length, staleToArchive: archive.length, apply }, null, 2));
  if (!apply) return;
  for (const item of updates) {
    await client.query("update door.assignments set unit_key = $1 where id = $2 and unit_key is null", [item.unitKey, item.id]);
  }
  for (const id of archive) {
    await client.query("update door.assignments set archived = true where id = $1 and archived = false", [id]);
  }
  const after = await client.query("select count(*) filter (where unit_key is null)::int as missing, count(*)::int as total from door.assignments");
  console.log(JSON.stringify(after.rows[0]));
});
