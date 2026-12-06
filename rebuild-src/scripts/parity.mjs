import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

const db = new DatabaseSync(".data/rebuild.db", { readOnly: true });
const snapshot = JSON.parse(readFileSync("src/data/notes.local.json", "utf8"));
const count = (sql) => Number(db.prepare(sql).get().n);
const report = {
  books: count("SELECT count(*) n FROM books"),
  units: count("SELECT count(*) n FROM units"),
  accounts: count("SELECT count(*) n FROM accounts"),
  annotations: count("SELECT count(*) n FROM annotations"),
  roots: count("SELECT count(*) n FROM annotations WHERE parent_id IS NULL"),
  teacherNotes: count("SELECT count(*) n FROM annotations a JOIN accounts p ON p.id=a.account_id WHERE p.role='teacher'"),
  sections: count("SELECT count(*) n FROM sections"),
  memberships: count("SELECT count(*) n FROM memberships"),
  votes: count("SELECT count(*) n FROM votes"),
  events: count("SELECT count(*) n FROM events"),
  assignments: count("SELECT count(*) n FROM assignments"),
  definitions: count("SELECT count(*) n FROM word_definitions"),
  orphanUnits: count("SELECT count(*) n FROM annotations a LEFT JOIN units u ON u.id=a.unit_id WHERE u.id IS NULL"),
  badRanges: count("SELECT count(*) n FROM annotations WHERE from_word < 0 OR to_word < from_word"),
  outOfText: count("SELECT count(*) n FROM annotations a JOIN units u ON u.id=a.unit_id WHERE a.to_word > u.words"),
};
const ids = new Set(db.prepare("SELECT legacy_id FROM annotations").all().map((row) => row.legacy_id));
const missing = snapshot.notes.filter((note) => !ids.has(note.id)).map((note) => note.id);
console.log(JSON.stringify({ ...report, missing, parity: JSON.stringify(report.annotations) === String(snapshot.notes.length) && !missing.length }, null, 2));
db.close();
