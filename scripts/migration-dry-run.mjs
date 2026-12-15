// Read-only migration dry-run for the live DB (ONTOLOGY-V2.md Phase 3/4).
//
// Pulls every live note + reading row and applies the selector/claim migration
// helpers WITHOUT writing, so the cutover can be reviewed before any schema
// change. Produces the exact migration map and orphan triage.

import { allReading, restCall } from "../lib/store.mjs";
import { resolveUnit } from "../lib/registry.mjs";
import { selectorFor, selectorResolves } from "../lib/selector.mjs";
import { claimFromNote, challengeFromNote, claimIsValid } from "../lib/learning.mjs";

const NOTES = "/notes?deleted_at=is.null&select=id,account_id,unit,from_word,to_word,quote,body,tag,thread_id,parent_id&order=created_at.asc&limit=5000";

const [reading, notes] = await Promise.all([allReading(5000), restCall(NOTES)]);

// ---- notes → selectors ----
const withSelector = notes.map((n) => ({
  ...n,
  selector: selectorFor({ from: n.from_word, to: n.to_word, quote: n.quote }, n.unit),
}));
const resolvable = withSelector.filter((n) => n.selector.unit_id);
const orphaned = withSelector.filter((n) => !n.selector.unit_id);

// ---- reading refs ----
const readingResolved = reading.filter((r) => resolveUnit(r.unit));
const readingOrphaned = reading.filter((r) => !resolveUnit(r.unit));

// ---- claim/challenge/verdict tags ----
const tagIs = (prefix) => (n) => String(n.tag || "").startsWith(prefix);
const claimNotes = notes.filter(tagIs("claim:"));
const challengeNotes = notes.filter(tagIs("challenge:"));
const verdictNotes = notes.filter((n) => String(n.tag || "").startsWith("claim-verdict"));
const malformedClaims = claimNotes.filter((n) => !claimIsValid(claimFromNote(n)));
const orphanChallenges = challengeNotes.filter((n) => !n.thread_id);

// ---- orphan triage ----
const orphanRows = [...new Set([...orphaned.map((n) => n.unit), ...readingOrphaned.map((r) => r.unit)])];
const triage = orphanRows.map((unit) => {
  const [slug, ordinal, title] = String(unit).split("::");
  const bySlug = resolveUnit(`${slug}::${ordinal}`); // does the title-free key resolve?
  let cause = "unknown";
  if (slug === "araby") cause = "removed work (araby is in the phase-1 REMOVE set)";
  else if (slug.startsWith("ap-")) cause = "ap- prefix drift (slug renamed in catalogue)";
  else if (bySlug) cause = `title drift (${slug}::${ordinal} resolves; stored title was "${title || ""}")`;
  else cause = "no matching work/unit";
  return { unit, cause, titleFreeResolves: Boolean(bySlug) };
});

const categoryOf = (unit) => {
  const s = String(unit || "");
  if (s === "araby::1::Araby" || s.startsWith("araby::")) return "removed-work (araby)";
  if (s.startsWith("ap-")) return "ap-prefix drift";
  if (/^discourse::[0-9a-f-]{36}::/.test(s)) return "discourse (UUID-keyed, not a book unit)";
  if (!s.includes("::")) return "title-only anchor (legacy/other feature)";
  return "book-unit drift";
};
const orphanCategories = {};
for (const u of orphanRows) {
  const c = categoryOf(u);
  orphanCategories[c] = (orphanCategories[c] || 0) + 1;
}

const report = {
  generated_at: new Date().toISOString(),
  counts: {
    notes: notes.length,
    reading_rows: reading.length,
    notes_resolvable: resolvable.length,
    notes_orphaned: orphaned.length,
    reading_resolvable: readingResolved.length,
    reading_orphaned: readingOrphaned.length,
    claim_tags: claimNotes.length,
    challenge_tags: challengeNotes.length,
    verdict_tags: verdictNotes.length,
    malformed_claims: malformedClaims.length,
    orphan_challenges: orphanChallenges.length,
  },
  orphan_categories: orphanCategories,
  orphan_triage: triage,
  orphan_note_units: orphaned.map((n) => n.unit),
  orphan_reading_units: readingOrphaned.map((r) => r.unit),
};

console.log(JSON.stringify(report, null, 2));
