// Apply the additive private-message paste metadata migration. Idempotent.
import { readFileSync } from "node:fs";
import { withProductionClient } from "./pg-pooler.mjs";

await withProductionClient(async (client) => {
  const sql = readFileSync(new URL("./migrations/2026-12-30-message-paste-meta.sql", import.meta.url), "utf8");
  await client.query("begin");
  try {
    await client.query(sql);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
  const column = await client.query(
    "select table_name, column_name, data_type from information_schema.columns where table_schema='door' and table_name='messages' and column_name='paste_meta'",
  );
  if (column.rowCount !== 1) throw new Error("messages.paste_meta was not created");
  console.log("message paste-origin migration applied:", JSON.stringify(column.rows[0]));
});
