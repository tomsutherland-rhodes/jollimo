// Additive class-room schema. The old board/chat tables are left untouched as
// an archive. Run with --apply to write; without it this only reports the plan.
import { readFileSync } from "node:fs";
import { withProductionClient } from "./pg-pooler.mjs";

const apply = process.argv.includes("--apply");
const sql = readFileSync(new URL("./migrations/2026-12-30-class-room.sql", import.meta.url), "utf8");

await withProductionClient(async (client) => {
  const before = await client.query(
    "select to_regclass('door.room_messages') as messages, to_regclass('door.room_poll_votes') as votes, to_regclass('door.room_endorsements') as endorsements, to_regclass('door.room_events') as events",
  );
  if (!apply) {
    console.log(JSON.stringify({ ok: true, dryRun: true, sqlBytes: Buffer.byteLength(sql), existing: before.rows[0], applyWith: "--apply" }, null, 2));
    return;
  }
  await client.query("begin");
  try {
    await client.query(sql);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
  const tables = await client.query(
    "select table_name from information_schema.tables where table_schema='door' and table_name in ('room_messages','room_poll_votes','room_endorsements','room_events') order by table_name",
  );
  if (tables.rowCount !== 4) throw new Error("class-room tables were not all created");
  const indexes = await client.query(
    "select indexname from pg_indexes where schemaname='door' and tablename in ('room_messages','room_poll_votes','room_endorsements','room_events') order by indexname",
  );
  if (!indexes.rows.some((row) => row.indexname === "room_messages_client_idx")) {
    throw new Error("room_messages_client_idx was not created");
  }
  const columns = await client.query(
    "select table_name, column_name, data_type from information_schema.columns where table_schema='door' and table_name in ('room_messages','room_poll_votes','room_endorsements','room_events') order by table_name, ordinal_position",
  );
  console.log(JSON.stringify({ ok: true, applied: true, tables: tables.rows.map((row) => row.table_name), indexes: indexes.rows.map((row) => row.indexname), columns: columns.rowCount }, null, 2));
});
