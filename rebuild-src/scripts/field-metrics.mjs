// Local field-health report. Reads .data/rebuild.db only.
import { DatabaseSync } from "node:sqlite";

const db = new DatabaseSync(".data/rebuild.db", { readOnly: true });
const notes = db.prepare("SELECT tag, body, parent_id FROM annotations WHERE held=0").all();
const words = notes.map((note) => String(note.body || "").trim().split(/\s+/).filter(Boolean).length).sort((a, b) => a - b);
const median = words.length ? words[Math.floor((words.length - 1) / 2)] : 0;
const tags = {};
for (const note of notes) tags[note.tag || "(none)"] = (tags[note.tag || "(none)"] || 0) + 1;
const roots = notes.filter((note) => !note.parent_id).length;
const replies = notes.length - roots;
const definitions = Number(db.prepare("SELECT count(*) n FROM word_definitions").get().n);
const lifts = Number(db.prepare("SELECT count(*) n FROM lifts").get().n);
console.log(JSON.stringify({ notes: notes.length, roots, replies, medianWords: median, definitions, lifts, tags }, null, 2));
db.close();
