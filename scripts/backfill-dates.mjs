// Phase 2 backfill — explicit date status per docs/ONTOLOGY-V2.md (I8).
//
// Every public Work must have a known date status; "unknown" is a valid,
// explicit state. Adds a PublicationEvent(confidence="unknown") for the
// public works that have no first-publication date yet.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { WORK_DATES } from "../lib/catalogue-meta.mjs";

const META = fileURLToPath(new URL("../lib/catalogue-meta.mjs", import.meta.url));
const src = readFileSync(META, "utf8");

const dated = new Set(Object.keys(WORK_DATES));
const undated = CATALOGUE.filter((work) => !dated.has(work.slug));
const now = new Date().toISOString();

for (const work of undated) {
  WORK_DATES[work.slug] = {
    year: null,
    kind: "first-publication",
    confidence: "unknown",
    sources: [],
    checkedAt: now,
  };
}

const marker = "export const WORK_DATES = ";
const start = src.indexOf(marker);
if (start < 0) throw new Error("WORK_DATES export not found");
const end = src.indexOf("};", start) + 2;
const block = marker + JSON.stringify(WORK_DATES, null, 2) + ";\n";
writeFileSync(META, src.slice(0, start) + block + src.slice(end), "utf8");
console.log(`backfilled ${undated.length} undated works → confidence "unknown"`);
