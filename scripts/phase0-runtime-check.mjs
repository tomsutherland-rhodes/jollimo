// PHASE 0 — read-only runtime reference check.
//
// Reads unit references only. It does not write rows and does not store note
// bodies or account identifiers. If the live database is unavailable, it
// reports that and exits 0.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { allReading, allNoteIndex } from "../lib/store.mjs";

const root = process.cwd();
const ids = JSON.parse(readFileSync(join(root, "migrations", "phase0", "ids.json"), "utf8"));
const known = new Set();
for (const unit of ids.units) {
  known.add(unit.legacy_key);
  known.add(unit.legacy_runtime_key);
  for (const alias of unit.runtime_aliases || []) known.add(alias);
}

const unique = (rows, field) => [...new Set(rows.map((row) => String(row[field] || "")).filter(Boolean))];

try {
  const readings = await allReading(20000);
  const notes = await allNoteIndex();
  const readingUnits = unique(readings, "unit");
  const noteUnits = unique(notes, "unit");
  const missingReading = readingUnits.filter((unit) => !known.has(unit));
  const missingNote = noteUnits.filter((unit) => !known.has(unit));
  const report = {
    status: "ok",
    reading_rows: readings.length,
    note_rows: notes.length,
    reading_unit_refs: readingUnits.length,
    note_unit_refs: noteUnits.length,
    unmatched_reading_unit_refs: missingReading.length,
    unmatched_note_unit_refs: missingNote.length,
    sample_unmatched_readings: missingReading.slice(0, 5),
    sample_unmatched_notes: missingNote.slice(0, 5),
  };
  writeFileSync(join(root, "migrations", "phase0", "runtime.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  const report = {
    status: "unavailable",
    reason: String(error.message || error).slice(0, 240),
    note: "No runtime rows were read or written.",
  };
  writeFileSync(join(root, "migrations", "phase0", "runtime.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
