// Build a disposable local SQLite copy. This never opens a production connection.
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const DB = join(ROOT, ".data", "rebuild.db");
mkdirSync(join(ROOT, ".data"), { recursive: true });
if (existsSync(DB)) rmSync(DB);

const books = JSON.parse(readFileSync("src/data/books.json", "utf8"));
const snapshot = JSON.parse(readFileSync("src/data/notes.local.json", "utf8"));
const corePath = join(ROOT, ".data", "snapshot-core.json");
const core = existsSync(corePath) ? JSON.parse(readFileSync(corePath, "utf8")) : { accounts: [], sections: [], memberships: [], votes: [], lifts: [], traces: [], flags: [], events: [], assignments: [] };

const db = new DatabaseSync(DB);
db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE books (slug TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL, year TEXT, genre TEXT, section TEXT);
  CREATE TABLE units (id INTEGER PRIMARY KEY, book_slug TEXT NOT NULL REFERENCES books(slug), unit_index INTEGER NOT NULL, title TEXT NOT NULL, words INTEGER, text TEXT NOT NULL DEFAULT "", UNIQUE(book_slug, unit_index));
  CREATE TABLE accounts (id TEXT PRIMARY KEY, pen_name TEXT NOT NULL, role TEXT NOT NULL);
  CREATE TABLE annotations (
    id TEXT PRIMARY KEY, legacy_id TEXT UNIQUE, unit_id INTEGER NOT NULL REFERENCES units(id),
    account_id TEXT NOT NULL REFERENCES accounts(id), from_word INTEGER NOT NULL, to_word INTEGER NOT NULL,
    quote TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, tag TEXT NOT NULL DEFAULT 'observation',
    held INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, parent_id TEXT, thread_id TEXT
  );
  CREATE INDEX annotations_unit ON annotations(unit_id, created_at);
  CREATE INDEX annotations_account ON annotations(account_id);
  CREATE TABLE sections (id TEXT PRIMARY KEY, name TEXT NOT NULL, teacher_id TEXT, created_at TEXT);
  CREATE TABLE memberships (section_id TEXT NOT NULL, account_id TEXT NOT NULL, started_at TEXT, PRIMARY KEY(section_id, account_id));
  CREATE TABLE votes (id TEXT PRIMARY KEY, note_id TEXT NOT NULL, voter_id TEXT NOT NULL, value INTEGER NOT NULL, reason TEXT, restatement TEXT, q REAL, created_at TEXT);
  CREATE TABLE lifts (note_id TEXT NOT NULL, account_id TEXT NOT NULL, reason TEXT, created_at TEXT, PRIMARY KEY(note_id, account_id));
  CREATE TABLE traces (id TEXT PRIMARY KEY, source_note_id TEXT, relation TEXT, target_book TEXT, target_unit TEXT, evidence TEXT, account_id TEXT, status TEXT, created_at TEXT);
  CREATE TABLE flags (id TEXT PRIMARY KEY, note_id TEXT, categories TEXT, urgent INTEGER, score REAL, excerpt TEXT, rationale TEXT, status TEXT, created_at TEXT);
  CREATE TABLE events (id TEXT PRIMARY KEY, kind TEXT, account_id TEXT, unit TEXT, at TEXT, meta TEXT);
  CREATE TABLE assignments (id TEXT PRIMARY KEY, teacher_id TEXT, section_id TEXT, book TEXT, unit TEXT, due_on TEXT, note TEXT, created_at TEXT, archived_at TEXT);
  CREATE TABLE prompts (id TEXT PRIMARY KEY, section_id TEXT, body TEXT NOT NULL, created_at TEXT);
  CREATE TABLE word_definitions (
    id TEXT PRIMARY KEY, word TEXT NOT NULL, normalized TEXT NOT NULL UNIQUE, cefr TEXT NOT NULL,
    body TEXT NOT NULL, unit_id INTEGER NOT NULL REFERENCES units(id),
    from_word INTEGER NOT NULL, to_word INTEGER NOT NULL, quote TEXT NOT NULL DEFAULT "",
    account_id TEXT NOT NULL REFERENCES accounts(id), created_at TEXT NOT NULL
  );
  CREATE INDEX word_definitions_unit ON word_definitions(unit_id);
`);

const insertBook = db.prepare("INSERT INTO books (slug,title,author,year,genre,section) VALUES (?,?,?,?,?,?)");
const insertUnit = db.prepare("INSERT INTO units (book_slug,unit_index,title,words,text) VALUES (?,?,?,?,?)");
const insertAccount = db.prepare("INSERT INTO accounts (id,pen_name,role) VALUES (?,?,?)");
const insertNote = db.prepare(`INSERT INTO annotations
  (id,legacy_id,unit_id,account_id,from_word,to_word,quote,body,tag,held,created_at,parent_id,thread_id)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);

const unitByKey = new Map();
db.exec("BEGIN");
try {
  for (const book of books) {
    insertBook.run(book.slug, book.title, book.author, String(book.year ?? ""), book.genre, book.section);
    for (const unit of book.units) {
      const result = insertUnit.run(book.slug, unit.index, unit.title, unit.words || 0, unit.text || "");
      unitByKey.set(`${book.slug}::${unit.index}::${unit.title}`, Number(result.lastInsertRowid));
    }
  }
  for (const [id, person] of Object.entries(snapshot.people)) insertAccount.run(id, person.penName, person.role);
  for (const person of core.accounts || []) db.prepare("INSERT OR IGNORE INTO accounts (id,pen_name,role) VALUES (?,?,?)").run(person.id, person.pen_name || "a reader", person.role || "pupil");
  for (const section of core.sections || []) db.prepare("INSERT OR IGNORE INTO sections (id,name,teacher_id,created_at) VALUES (?,?,?,?)").run(section.id, section.name, section.teacher_id, section.created_at);
  for (const row of core.memberships || []) db.prepare("INSERT OR IGNORE INTO memberships (section_id,account_id,started_at) VALUES (?,?,?)").run(row.section_id, row.account_id, row.started_at);
  for (const row of core.votes || []) db.prepare("INSERT OR IGNORE INTO votes (id,note_id,voter_id,value,reason,restatement,q,created_at) VALUES (?,?,?,?,?,?,?,?)").run(row.id, row.note_id, row.voter_id, row.value, row.reason, row.restatement, row.q, row.created_at);
  for (const row of core.lifts || []) db.prepare("INSERT OR IGNORE INTO lifts (note_id,account_id,reason,created_at) VALUES (?,?,?,?)").run(row.note_id, row.account_id, row.reason, row.created_at);
  for (const row of core.traces || []) db.prepare("INSERT OR IGNORE INTO traces (id,source_note_id,relation,target_book,target_unit,evidence,account_id,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)").run(row.id, row.source_note_id, row.relation, row.target_book, row.target_unit, row.evidence, row.account_id, row.status, row.created_at);
  for (const row of core.flags || []) db.prepare("INSERT OR IGNORE INTO flags (id,note_id,categories,urgent,score,excerpt,rationale,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)").run(row.id, row.note_id, JSON.stringify(row.categories || []), row.urgent ? 1 : 0, row.score, row.excerpt, row.rationale, row.status, row.created_at);
  for (const row of core.events || []) db.prepare("INSERT OR IGNORE INTO events (id,kind,account_id,unit,at,meta) VALUES (?,?,?,?,?,?)").run(row.id, row.kind, row.account_id, row.unit, row.at, JSON.stringify(row.meta || {}));
  for (const row of core.assignments || []) db.prepare("INSERT OR IGNORE INTO assignments (id,teacher_id,section_id,book,unit,due_on,note,created_at,archived_at) VALUES (?,?,?,?,?,?,?,?,?)").run(row.id, row.teacher_id ?? null, row.section_id ?? null, row.book ?? null, row.unit ?? null, row.due_on ?? null, row.note ?? null, row.created_at ?? null, row.archived_at ?? null);
  let unmatched = 0;
  for (const note of snapshot.notes) {
    const unitId = unitByKey.get(note.unit);
    if (!unitId) { unmatched += 1; continue; }
    insertNote.run(note.id, note.id, unitId, note.account_id, Number(note.from_word) || 0, Number(note.to_word) || 0,
      note.quote || "", note.body || "", note.tag || "observation", note.held_at ? 1 : 0,
      note.created_at || new Date().toISOString(), note.parent_id || null, note.thread_id || null);
  }
  db.exec("COMMIT");
  console.log(JSON.stringify({ db: DB, books: books.length, units: unitByKey.size, notes: snapshot.notes.length, unmatched }));
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
} finally {
  db.close();
}
