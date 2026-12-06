// Phase 6 local cutover rehearsal. Never opens the production database.
// Source and target are disposable SQLite files under .data/.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const SOURCE = ".data/rebuild.db";
const TARGET = ".data/cutover-target.db";
const RESTORE = ".data/cutover-restore.db";
const BACKUP = ".data/cutover-backup.json";
const TABLES = ["books", "units", "accounts", "annotations", "sections", "memberships", "votes", "lifts", "traces", "flags", "events", "assignments", "prompts", "word_definitions"];
const hashNotes = (db) => createHash("sha256").update(db.prepare("SELECT id || '|' || unit_id || '|' || from_word || '|' || to_word || '|' || quote || '|' || body || '|' || COALESCE(parent_id,'') FROM annotations ORDER BY id").all().map((row) => Object.values(row).join("|")).join("\n")).digest("hex");
const count = (db, table) => Number(db.prepare(`SELECT count(*) n FROM ${table}`).get().n);

if (!existsSync(SOURCE)) throw new Error("missing .data/rebuild.db");
mkdirSync(".data", { recursive: true });
for (const path of [TARGET, RESTORE]) if (existsSync(path)) rmSync(path);

const source = new DatabaseSync(SOURCE, { readOnly: true });
const backup = { generatedAt: new Date().toISOString(), tables: {} };
for (const table of TABLES) backup.tables[table] = source.prepare(`SELECT * FROM ${table}`).all();
backup.annotationHash = hashNotes(source);
writeFileSync(BACKUP, JSON.stringify(backup, null, 2), "utf8");

// Restore the backup into a disposable target, with the same schema.
const schema = source.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND sql IS NOT NULL").all().map((row) => row.sql);
source.close();
const target = new DatabaseSync(TARGET);
target.exec("PRAGMA foreign_keys = OFF");
for (const statement of schema) target.exec(statement);
for (const table of TABLES) {
  const rows = backup.tables[table];
  if (!rows.length) continue;
  const columns = Object.keys(rows[0]);
  const insert = target.prepare(`INSERT INTO ${table} (${columns.join(",")}) VALUES (${columns.map(() => "?").join(",")})`);
  for (const row of rows) insert.run(...columns.map((column) => row[column]));
}
target.exec("PRAGMA foreign_keys = ON");
const targetHash = hashNotes(target);
const restored = new DatabaseSync(RESTORE);
restored.exec("PRAGMA foreign_keys = OFF");
for (const statement of schema) restored.exec(statement);
for (const table of TABLES) {
  const rows = backup.tables[table];
  if (!rows.length) continue;
  const columns = Object.keys(rows[0]);
  const insert = restored.prepare(`INSERT INTO ${table} (${columns.join(",")}) VALUES (${columns.map(() => "?").join(",")})`);
  for (const row of rows) insert.run(...columns.map((column) => row[column]));
}
const restoredHash = hashNotes(restored);

// Dual-write probe inside rolled-back transactions. Neither database is changed.
const sample = target.prepare("SELECT unit_id, account_id FROM annotations LIMIT 1").get();
const probe = `cutover-probe-${Date.now()}`;
const insertProbe = (db) => db.prepare(`INSERT INTO annotations (id,legacy_id,unit_id,account_id,from_word,to_word,quote,body,tag,held,created_at,parent_id,thread_id)
  VALUES (?,NULL,?,?,0,0,'','cutover probe','commentary',0,?,NULL,NULL)`).run(probe, sample.unit_id, sample.account_id, new Date().toISOString());
target.exec("BEGIN");
const beforeTarget = count(target, "annotations");
insertProbe(target);
const duringTarget = count(target, "annotations");
target.exec("ROLLBACK");
const afterTarget = count(target, "annotations");
const targetProbeGone = !target.prepare("SELECT id FROM annotations WHERE id=?").get(probe);

const checks = {
  sourceAnnotations: backup.tables.annotations.length,
  targetAnnotations: count(target, "annotations"),
  restoredAnnotations: count(restored, "annotations"),
  sourceHash: backup.annotationHash.slice(0, 16),
  targetHash: targetHash.slice(0, 16),
  restoredHash: restoredHash.slice(0, 16),
  hashParity: backup.annotationHash === targetHash && targetHash === restoredHash,
  dualWriteInserted: duringTarget === beforeTarget + 1,
  dualWriteRolledBack: afterTarget === beforeTarget && targetProbeGone,
  sourceTableCounts: Object.fromEntries(TABLES.map((table) => [table, backup.tables[table].length])),
  targetTableCounts: Object.fromEntries(TABLES.map((table) => [table, count(target, table)])),
};
checks.tableParity = TABLES.every((table) => checks.sourceTableCounts[table] === checks.targetTableCounts[table]);
checks.pass = checks.hashParity && checks.tableParity && checks.dualWriteInserted && checks.dualWriteRolledBack;

target.close();
restored.close();
rmSync(TARGET);
rmSync(RESTORE);
console.log(JSON.stringify(checks, null, 2));
if (!checks.pass) process.exit(1);
