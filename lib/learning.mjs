// Learning context (ONTOLOGY-V2.md §6) — Assignment, Claim, Challenge, Verdict.
//
// The live feature still stores claims as note tags (`claim:<section>:<element>`,
// `challenge:…`, `claim-verdict:…`). This module is the target data model plus the
// tag→row migration and the I12–I14 validation gates, so the migration to real
// rows can be reviewed before any schema change.

import { publicationById, units, resolveUnit } from "./registry.mjs";
import { ELEMENTS, claimSectionOf, claimElement, challengeElement } from "./claims.mjs";

// ---- entity factories (shapes per §6.2 / §6.3) ----

export function assignment({ id, club_id, publication_id, unit_start, unit_end, title, instructions = null, opens_at = null, due_at = null, created_by, status = "draft" }) {
  return { id, club_id, publication_id, unit_start, unit_end, title, instructions, opens_at, due_at, created_by, status, created_at: new Date().toISOString() };
}

export function claim({ id, club_id, assignment_id = null, publication_id = null, unit_id, annotation_id = null, element, status = "provisional", created_by }) {
  return { id, club_id, assignment_id, publication_id, unit_id, annotation_id, element, status, created_by, created_at: new Date().toISOString(), settled_at: null };
}

export function challenge({ id, claim_id, account_id, argument = "", evidence_id = null, status = "open" }) {
  return { id, claim_id, account_id, argument, evidence_id, status, created_at: new Date().toISOString() };
}

export function verdict({ id, claim_id, verdict, rationale = "", decided_by }) {
  return { id, claim_id, verdict, rationale, decided_by, decided_at: new Date().toISOString() };
}

// ---- migration: note tags → rows ----

/** `claim:<section>:<element>` note → Claim row (unit resolved to a ULID). */
export function claimFromNote(note) {
  const element = claimElement(note?.tag);
  if (!element) return null;
  return claim({
    id: note.id,
    club_id: claimSectionOf(note.tag),
    unit_id: resolveUnit(note.unit),
    annotation_id: note.id,
    element,
    created_by: note.account_id,
  });
}

/** `challenge:<section>:<element>` note → Challenge row (thread_id = claim note id). */
export function challengeFromNote(note) {
  const element = challengeElement(note?.tag);
  if (!element) return null;
  return challenge({
    id: note.id,
    claim_id: note.thread_id || null,
    account_id: note.account_id,
    argument: note.body || "",
    evidence_id: note.id,
  });
}

// ---- invariants (I12–I14) ----

/** I12 — an Assignment references an existing Publication with an in-range unit span. */
export function assignmentIsValid(a) {
  if (!a || !a.club_id || !a.publication_id) return false;
  if (!publicationById.has(a.publication_id)) return false;
  const start = Number(a.unit_start);
  const end = Number(a.unit_end);
  if (Number.isNaN(start) || Number.isNaN(end) || start > end) return false;
  const ordinals = units.filter((u) => u.publication_id === a.publication_id).map((u) => u.ordinal);
  return ordinals.length > 0 && start >= Math.min(...ordinals) && end <= Math.max(...ordinals);
}

/** I13 — a Claim references an element from the vocabulary and a unit/publication/assignment. */
export function claimIsValid(c) {
  return Boolean(c && c.element && ELEMENTS.includes(c.element) && (c.assignment_id || c.unit_id));
}

/** I14 — a Challenge references a Claim. */
export function challengeIsValid(ch) {
  return Boolean(ch && ch.claim_id);
}

/** I14 — a Verdict references a Claim with a valid outcome. */
export function verdictIsValid(v) {
  return Boolean(v && v.claim_id && ["sustained", "revised", "rejected"].includes(v.verdict));
}
