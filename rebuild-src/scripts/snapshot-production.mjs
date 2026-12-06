// Full read-only production snapshot. No production writes.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const door = "C:/Users/south/Documents/40 Tooling/4 Websites/Passage Reading/door";
const store = await import(pathToFileURL(`${door}/store.mjs`).href);
const TABLES = ["accounts", "assignments", "chat_messages", "club_members", "club_scores", "club_texts", "clubs", "data_requests", "definitions", "devices", "enrolment_tokens", "events", "flags", "game_content", "handouts", "leaf_requirements", "lifts", "messages", "notes", "notifications", "reading", "reviews", "seat_tokens", "section_memberships", "sections", "sessions", "standing", "steward_requests", "structure_marks", "traces", "votes"];
const backup = { generatedAt: new Date().toISOString(), tables: {}, counts: {}, hashes: {} };

for (const table of TABLES) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    let page = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        page = await store.restCall(`/${table}?select=*&limit=1000&offset=${offset}`);
        break;
      } catch (error) {
        if (attempt === 2) throw new Error(`${table}: ${error.message}`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
    rows.push(...page);
    if (page.length < 1000) break;
  }
  backup.tables[table] = rows;
  backup.counts[table] = rows.length;
  backup.hashes[table] = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  console.log(table, rows.length);
}

mkdirSync("C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/rebuild/.data", { recursive: true });
const path = `C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/rebuild/.data/production-snapshot-${Date.now()}.json`;
writeFileSync(path, JSON.stringify(backup), "utf8");
console.log(JSON.stringify({ path, counts: backup.counts }));
