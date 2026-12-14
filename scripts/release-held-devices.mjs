import pg from "file:///C:/Users/south/Documents/40%20Tooling/4%20Websites/Jollimo/coming-soon/node_modules/pg/lib/index.js";
const { Client } = pg;
import { identifierFor } from "file:///C:/Users/south/Documents/40%20Tooling/4%20Websites/Jollimo/coming-soon/lib/auth.mjs";
import fs from "node:fs";

const code = process.argv[2];
if (!/^\d{5,6}$/.test(String(code || ""))) {
  console.error("usage: node scripts/release-held-devices.mjs <reader-code>");
  process.exit(1);
}

let raw = "";
for (const line of fs.readFileSync("C:/Users/south/.dsh/secrets/jollimo-production-db.env", "utf8").split(/\r?\n/)) {
  if (line.startsWith("SUPABASE_DB_URL=")) raw = line.slice("SUPABASE_DB_URL=".length).trim().replace(/^"|"$/g, "");
}
const url = new URL(raw);
const client = new Client({ host: "aws-0-ap-southeast-1.pooler.supabase.com", port: 6543, user: "postgres.zpfrpugmwmlfehalzhgf", password: decodeURIComponent(url.password), database: "postgres", ssl: { rejectUnauthorized: false } });
await client.connect();
const account = (await client.query("select id from door.accounts where identifier = $1 limit 1", [identifierFor(code)])).rows[0];
if (!account) {
  console.log(JSON.stringify({ code, found: false }));
  process.exit(1);
}
const held = await client.query("delete from door.devices where account_id = $1 and held = true returning id", [account.id]);
const live = await client.query("select count(distinct device_id)::int n from door.sessions where account_id = $1 and created_at > now() - interval '60 minutes'", [account.id]);
console.log(JSON.stringify({ code, found: true, heldReleased: held.rowCount, liveDevices: live.rows[0].n }));
await client.end();
