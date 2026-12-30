// Issue a unique pen name to every account that lacks one. Dry-run by
// default; --apply writes only the missing names.
import { withProductionClient } from "./pg-pooler.mjs";

const apply = process.argv.includes("--apply");
const ADJECTIVES = ["Quiet", "Pale", "Winter", "Grey", "Salt", "Feral", "Amber", "Low", "Bright", "Still", "Unquiet", "Late", "Second", "Small", "Open"];
const NOUNS = ["Heron", "Lamp", "Harbour", "Ink", "Fog", "Fen", "Bell", "Compass", "Margin", "Watchman", "Lantern", "Signal", "Cartographer", "Candle", "Window"];
const missingName = (value) => !value || !String(value).trim();

await withProductionClient(async (client) => {
  const rows = (await client.query("select id, pen_name from door.accounts order by created_at, id")).rows;
  const used = new Set(rows.map((row) => String(row.pen_name || "").trim().toLowerCase()).filter(Boolean));
  const missing = rows.filter((row) => missingName(row.pen_name));
  const assignments = [];
  for (const row of missing) {
    let name = "";
    for (let attempt = 0; attempt < 200 && !name; attempt += 1) {
      const base = `${ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)]} ${NOUNS[Math.floor(Math.random() * NOUNS.length)]}`;
      const candidate = attempt > 80 ? `${base} ${2 + (attempt % 89)}` : base;
      if (!used.has(candidate.toLowerCase())) name = candidate;
    }
    if (!name) name = `Reader ${Date.now().toString(36).slice(-5)}${assignments.length}`;
    if (!name || name.length > 24 || used.has(name.toLowerCase())) throw new Error("Could not generate a unique pen name");
    used.add(name.toLowerCase());
    assignments.push({ id: row.id, name });
  }
  console.log(JSON.stringify({ accounts: rows.length, missingPenNames: missing.length, generated: assignments.length, apply }, null, 2));
  if (!apply) return;
  for (const item of assignments) {
    await client.query("update door.accounts set pen_name = $1 where id = $2 and (pen_name is null or btrim(pen_name) = '')", [item.name, item.id]);
  }
  const after = await client.query("select count(*) filter (where pen_name is null or btrim(pen_name) = '')::int as missing from door.accounts");
  console.log(JSON.stringify({ missingAfter: after.rows[0].missing }));
});
