// FRBR-lite Catalog registry (ONTOLOGY-V2.md Phase 1).
//
// Loads the Phase 0 ULID sidecar (migrations/phase0/ids.json) and exposes the
// Work / Agent / Expression / Publication / Unit entities plus key resolution.
//
// Key model:
//   unit.id                ULID (stable identity — never changes)
//   unit.legacy_key        `${slug}::${ordinal}`           (I19-compliant, no title)
//   unit.legacy_runtime_key `${slug}::${ordinal}::${title}` (current live key, kept for back-compat)
//   unit.runtime_aliases   [`${slug}::${title}`, ...]       (historical aliases)
//
// `resolveUnit` maps any of the above back to a stable ULID, which is the
// migration bridge for reading rows and notes that still use the old key.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const IDS = JSON.parse(
  readFileSync(fileURLToPath(new URL("../migrations/phase0/ids.json", import.meta.url)), "utf8"),
);

export const works = IDS.works;
export const agents = IDS.agents;
export const expressions = IDS.expressions;
export const publications = IDS.publications;
export const units = IDS.units;
export const counts = IDS.counts;

const index = (rows, key) => new Map(rows.map((row) => [key(row), row]));

export const workById = index(works, (w) => w.id);
export const workBySlug = index(works, (w) => w.slug);
export const publicationById = index(publications, (p) => p.id);
export const publicationBySlug = index(publications, (p) => p.slug);
export const expressionById = index(expressions, (e) => e.id);
export const agentById = index(agents, (a) => a.id);
export const agentByName = index(agents, (a) => a.name);
export const unitById = index(units, (u) => u.id);
export const unitByLegacyKey = index(units, (u) => u.legacy_key); // slug::ordinal
export const unitByRuntimeKey = index(units, (u) => u.legacy_runtime_key); // slug::ordinal::title

const aliasOwners = new Map();
for (const unit of units) {
  for (const alias of unit.runtime_aliases || []) {
    if (!aliasOwners.has(alias)) aliasOwners.set(alias, unit.id);
  }
}

// Migration triage for the handful of live references whose key drifted
// (ap- prefix, a title-only anchor, or a stale title). Each maps a legacy
// reference to its current slug::ordinal key.
const ORPHAN_ALIASES = {
  "ap-prufrock-and-other-observations::4::Rhapsody on a Windy Night": "prufrock-and-other-observations::4",
  "Hills Like White Elephants": "hills-like-white-elephants::1",
  "Sonnet 130: My Mistress' Eyes Are Nothing Like the Sun": "poem-william-shakespeare-sonnet-130-my-mistress-eyes-are-nothing-like-the-sun::1",
  "collected-poems-roy-campbell::1::Collected Poems": "collected-poems-roy-campbell::1",
};

/**
 * Map any unit reference (ULID, legacy key, runtime key, or historical alias)
 * to the stable unit ULID. Returns null when the reference is unknown — the
 * signal that an annotation or reading row has drifted (ontology I11/I19).
 */
export function resolveUnit(ref) {
  if (!ref) return null;
  if (unitById.has(ref)) return ref;
  if (unitByRuntimeKey.has(ref)) return unitByRuntimeKey.get(ref).id;
  if (unitByLegacyKey.has(ref)) return unitByLegacyKey.get(ref).id;
  if (aliasOwners.has(ref)) return aliasOwners.get(ref);
  if (ORPHAN_ALIASES[ref]) return resolveUnit(ORPHAN_ALIASES[ref]);
  return null;
}

/** Stable, I19-compliant unit key (no mutable title). */
export function stableUnitKey(unit) {
  return unit.id;
}

/** Current public-key shape for a work: one publication per unit. */
export function workFor(workId) {
  const work = workById.get(workId);
  if (!work) return null;
  const pub = publicationBySlug.get(work.slug);
  const unitRows = units.filter((u) => u.work_id === workId);
  return { work, publication: pub || null, units: unitRows };
}

/** Contribution-derived author set for a work (ontology I9/I10). */
export function authorsFor(workId) {
  const work = workById.get(workId);
  if (!work || !work.author_id) return [];
  const agent = agentById.get(work.author_id);
  return agent ? [{ agent_id: work.author_id, role: "author", name: agent.name }] : [];
}
