// Backfill first-completion events for works that are already at/above the
// read threshold. The best available completion time is the latest last_beat
// among the work's reading rows. Dry-run by default; --apply writes.
import { CATALOGUE } from "../lib/catalogue.mjs";
import { readBookFor } from "../lib/reading-state.mjs";
import { withProductionClient } from "./pg-pooler.mjs";

const apply = process.argv.includes("--apply");
const books = new Map(CATALOGUE.map((book) => [book.slug, book]));
await withProductionClient(async (client) => {
  const reading = (await client.query("select account_id, unit, leaf, seconds, last_beat from door.reading")).rows;
  const requirements = (await client.query("select unit, leaf, need from door.leaf_requirements where leaf = 0")).rows;
  const existing = new Set((await client.query("select account_id, unit from door.events where kind = 'work-read'")).rows.map((row) => `${row.account_id}|${row.unit}`));
  const byAccount = new Map();
  for (const row of reading) {
    const book = String(row.unit || "").split("::")[0];
    if (!books.has(book)) continue;
    if (!byAccount.has(row.account_id)) byAccount.set(row.account_id, new Map());
    const works = byAccount.get(row.account_id);
    if (!works.has(book)) works.set(book, []);
    works.get(book).push(row);
  }
  const pending = [];
  for (const [accountId, works] of byAccount) {
    for (const [book, rows] of works) {
      if (existing.has(`${accountId}|${book}`)) continue;
      const state = readBookFor(books.get(book), rows, requirements);
      if (!state.read) continue;
      const at = rows.reduce((latest, row) => (row.last_beat && String(row.last_beat) > String(latest || "") ? row.last_beat : latest), null);
      pending.push({ accountId, book, at: at || new Date().toISOString() });
    }
  }
  console.log(JSON.stringify({ completedWorkEvents: pending.length, apply }, null, 2));
  if (!apply) return;
  for (const item of pending) {
    await client.query(
      "insert into door.events (kind, account_id, unit, at, meta) values ('work-read', $1, $2, $3, $4::jsonb) on conflict do nothing",
      [item.accountId, item.book, item.at, JSON.stringify({ book: item.book, backfilled: true })],
    );
  }
  const after = await client.query("select count(*)::int as n from door.events where kind = 'work-read'");
  console.log(JSON.stringify({ workReadEventsNow: after.rows[0].n }));
});
