// Merge legacy `slug::ordinal::title` reading rows into the canonical
// `slug::ordinal` unit as one leaf-0 total. Dry-run by default; --apply writes.
import { withProductionClient } from "./pg-pooler.mjs";

const apply = process.argv.includes("--apply");
await withProductionClient(async (client) => {
  const counts = await client.query(`
    select count(*)::int as composite,
           count(*) filter (where unit ~ '^[^:]+::[0-9]+::')::int as matching
    from door.reading`);
  console.log(JSON.stringify({ ...counts.rows[0], apply }, null, 2));
  if (!apply) return;
  await client.query("begin");
  try {
    await client.query(`
      insert into door.reading (account_id, unit, leaf, seconds, last_beat)
      select account_id,
             split_part(unit, '::', 1) || '::' || split_part(unit, '::', 2) as canonical,
             0 as leaf,
             sum(seconds)::real as seconds,
             max(last_beat) as last_beat
      from door.reading
      where unit ~ '^[^:]+::[0-9]+::'
      group by account_id, 2
      on conflict (account_id, unit, leaf) do update
        set seconds = door.reading.seconds + excluded.seconds,
            last_beat = greatest(door.reading.last_beat, excluded.last_beat)`);
    const removed = await client.query("delete from door.reading where unit ~ '^[^:]+::[0-9]+::'");
    await client.query("commit");
    const after = await client.query("select count(*) filter (where unit ~ '^[^:]+::[0-9]+::')::int as composite from door.reading");
    console.log(JSON.stringify({ mergedAndRemoved: removed.rowCount, remainingComposite: after.rows[0].composite }, null, 2));
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
});
