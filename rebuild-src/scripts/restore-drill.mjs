// Local restore rehearsal. Copies the disposable SQLite database, opens the
// copy read-only, and verifies every table and annotation content hash.
import { copyFileSync, existsSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const source = ".data/rebuild.db";
const restored = ".data/restore-drill.db";
if (!existsSync(source)) throw new Error("missing .data/rebuild.db");
if (existsSync(restored)) rmSync(restored);
copyFileSync(source, restored);

const original = new DatabaseSync(source, { readOnly: true });
const copy = new DatabaseSync(restored, { readOnly: true });
const tables = ["books", "units", "accounts", "annotations", "sections", "memberships", "votes", "lifts", "traces", "flags", "events", "assignments", "prompts", "word_definitions"];
const count = (db, table) => Number(db.prepare(`SELECT count(*) n FROM ${table}`).get().n);
const hashNotes = (db) => createHash("sha256").update(db.prepare("SELECT id || '|' || unit_id || '|' || from_word || '|' || to_word || '|' || body FROM annotations ORDER BY id").all().map((row) => Object.values(row).join("|")).join("\n")).digest("hex");
const report = Object.fromEntries(tables.map((table) => [table, { original: count(original, table), restored: count(copy, table) }]));
console.log(JSON.stringify({ tables: report, originalHash: hashNotes(original).slice(0, 16), restoredHash: hashNotes(copy).slice(0, 16), equal: JSON.stringify(report) === JSON.stringify(Object.fromEntries(tables.map((table) => [table, { original: count(copy, table), restored: count(original, table) }]))) && hashNotes(original) === hashNotes(copy) }, null, 2));
original.close();
copy.close();
rmSync(restored);
