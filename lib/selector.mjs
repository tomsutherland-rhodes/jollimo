// Annotation selector (ONTOLOGY-V2.md §5.3) — W3C Web Annotation shaped.
//
// A note is anchored by word offsets and a quote. The selector adds the two
// things that make it survive edition changes:
//   text_hash  the sha256 of the unit text (from the registry) — the edition
//              fingerprint; when it differs the passage has moved.
//   unit_id    the stable ULID the selector targets (via resolveUnit).
//
// `selectorResolves` is the I11 gate: a selector resolves iff its text_hash
// matches the unit it points at.

import { resolveUnit, unitById } from "./registry.mjs";

/** Build a selector for a note anchored at a unit reference. */
export function selectorFor(note, unitRef) {
  const unitId = typeof unitRef === "string" ? resolveUnit(unitRef) : unitRef?.id ?? null;
  const unit = unitId ? unitById.get(unitId) : null;
  const startValue = Number(note?.from_word ?? note?.from);
  const endValue = Number(note?.to_word ?? note?.to);
  return {
    quote: String(note?.quote || ""),
    prefix: String(note?.prefix || ""),
    suffix: String(note?.suffix || ""),
    start: Number.isFinite(startValue) ? startValue : null,
    end: Number.isFinite(endValue) ? endValue : null,
    text_hash: unit?.text_hash || null,
    unit_id: unitId,
  };
}

/** True when the selector's fingerprint matches the unit it targets. */
export function selectorResolves(selector) {
  if (!selector || !selector.unit_id || !selector.text_hash) return false;
  const unit = unitById.get(selector.unit_id);
  return Boolean(unit && unit.text_hash === selector.text_hash);
}

/** Batch migration helper: attach a resolvable selector to each note. */
export function selectorsForNotes(notes) {
  return (notes || []).map((note) => ({ ...note, selector: selectorFor(note, note.unit) }));
}
