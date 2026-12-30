// Replace trusted leaf-0 requirements with values derived from the catalogue.
// The importer writes both stable (`slug::ordinal`) and current-reader
// (`slug::ordinal::title`) keys, using the exact same formula as /beat.
// Safe to re-run; no old multi-leaf rows are deleted (completion ignores them).
import { CATALOGUE } from "../lib/catalogue.mjs";
import { withProductionClient } from "./pg-pooler.mjs";

const apply = process.argv.includes("--apply");
const WPM = 420;
const MIN_NEED = 3;
const round1 = (value) => Math.round(value * 10) / 10;
const rows = new Map();
for (const work of CATALOGUE) {
  for (const unit of work.units || []) {
    const ordinal = Number(unit.index);
    const words = Number(unit.words) || 0;
    if (!ordinal || !words) continue;
    const need = Math.max(MIN_NEED, round1((words * 60) / WPM));
    for (const key of [`${work.slug}::${ordinal}`, `${work.slug}::${ordinal}::${unit.title}`]) {
      rows.set(`${key}::0`, { unit: key, leaf: 0, words, need });
    }
  }
}
const list = [...rows.values()];
const summary = {
  ok: true,
  catalogueUnits: CATALOGUE.reduce((sum, work) => sum + (work.units || []).length, 0),
  requirementRows: list.length,
  minNeed: Math.min(...list.map((row) => row.need)),
  maxNeed: Math.max(...list.map((row) => row.need)),
};
if (!apply) {
  console.log(JSON.stringify({ ...summary, dryRun: true, applyWith: "--apply" }, null, 2));
  process.exit(0);
}
await withProductionClient(async (client) => {
  await client.query("begin");
  try {
    for (let offset = 0; offset < list.length; offset += 500) {
      const batch = list.slice(offset, offset + 500);
      await client.query(
        `insert into door.leaf_requirements (unit, leaf, words, need)
         select x.unit, x.leaf, x.words, x.need
         from jsonb_to_recordset($1::jsonb) as x(unit text, leaf integer, words integer, need numeric)
         on conflict (unit, leaf) do update
           set words = excluded.words, need = excluded.need`,
        [JSON.stringify(batch)],
      );
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
  const check = await client.query(
    "select count(*)::int as rows from door.leaf_requirements where leaf = 0 and unit = any($1::text[])",
    [list.map((row) => row.unit)],
  );
  console.log(JSON.stringify({ ...summary, applied: true, verifiedRows: check.rows[0].rows }, null, 2));
  if (check.rows[0].rows !== list.length) throw new Error("leaf requirement import verification failed");
});
