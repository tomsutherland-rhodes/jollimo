# Jollimo annotations vs Hulu marking/annotation

**Date:** 2026-12-17  
**Reference:** Hulu Rust 0.1.0, schema 57, commit `d1828c9` plus the 2026-12-17
data-only changes; comparison against the portable Hulu marking/annotation
specification.

## Verdict

They are different products that share an anchor pattern. Jollimo is a
**reader-owned, publication-scoped, social annotation system**. Hulu is a
**teacher-owned marking copy over an immutable pupil answer**.

For collaborative reading, Jollimo is the stronger model: annotations belong to
readers, live on the published edition, survive moderation/review, and connect
to replies, votes, claims, challenges, verdicts, discourse and an AI judgment
ledger. Hulu's model is stronger for formal per-pupil marking: rubric criteria,
marks, overall comments, standards and a per-pupil final lock.

The right move is to keep Jollimo's annotation model and borrow Hulu's
server-side correctness ideas. Do not replace Jollimo's social annotation layer
with Hulu's marking component.

## Side by side

| Dimension | Jollimo | Hulu |
|---|---|---|
| What is annotated | A passage in a published book unit | An immutable archived pupil answer/response |
| Who owns the annotation | Reader (pupil or teacher) | Teacher/marker |
| Visibility | Private → reviewed → shared, with held state | Teacher-only marking copy; final does not publish |
| Anchor | `unit` reference + word indices `from_word`/`to_word` + quote (target adds prefix/suffix/text hash/unit ID) | Response index + Unicode code-point range + quote + quote hash + answer hash |
| Server anchor validation | Current `/note` trusts client `from`/`to`/`quote`; tag is validated, range/quote against canonical text is not | Validates range, quote, hashes and final state server-side |
| Overlap | Word registry decorates words with multiple classes, so overlapping notes visually compose | A4 segmented range map; older inline layer refuses overlaps |
| Replies/threads | Replies, `parent_id`, `thread_id`, shared/held review | Annotation note only; no social replies in this component |
| Votes / lifts / traces | Votes, lifts, traces, claims, challenges, verdicts | None; separate mark/rubric model |
| Rubric/standards | Claims and elements; no rubric criteria/scales/overall comment | Criteria, scales, levels, descriptors, standards, maximum, crosswalk |
| Final state | Review/held states; no per-pupil marking final | Per-(assessment,pupil) final, server-enforced, reopen audited |
| AI | Qwen/rules review and a target immutable Judgment ledger | Explicitly outside this component |
| Privacy | Pen names; no grades; private/public share controls | Pupil names/numbers/classes in teacher marking copy |
| Export/print | Notes export (markdown/json/csv); reader views | Browser-printed A4 marking copy; no native export |
| Storage | Jollimo `door.notes` / target `reading.annotation` + `selector` | `submission_annotation` + `mark` + `marking_final` |

## Jollimo's current strengths

- **The reader is the author.** Annotations are not a teacher's private markup;
  they are reader activity, visible to the club after review. That is a
  different and richer social object than a teacher's marking note.
- **Publication-scoped anchors.** An annotation belongs to a book unit and can be
  carried through edition changes by the target `Selector` (`quote`, `prefix`,
  `suffix`, `text_hash`, `unit_id`). Hulu anchors to the pupil's archived file;
  Jollimo anchors to the published edition.
- **Overlapping annotations are normal.** The reader client's `WordRegistry`
  keeps a set of decoration classes per word, so overlapping notes do not
  require nested DOM elements. This matches the spirit of Hulu's segmented range
  advice but is better suited to a long reading page with word-level anchors.
- **Social and epistemic structure.** Replies, votes, lifts, traces, claims,
  challenges and verdicts are first-class; Hulu deliberately keeps those out of
  scope.
- **Moderation and AI are explicit.** Shared notes go through `/note-review`;
  held notes keep their state; the target ontology records automated decisions
  in an immutable `assessment.judgment` ledger rather than mixing them into
  reader-authored annotations.
- **Privacy-first defaults.** Pen names, no emails/grades, private notes and
  deliberate sharing. Hulu's marking copy is a teacher record with names and
  numbers.
- **The target schema is broader.** Publication/Unit/Annotation/Selector, stable
  IDs, append-only judgments and withdrawal semantics make the target ontology a
  better long-lived reading model than a flat local marking record.

## Where Hulu is stronger / what Jollimo should learn

1. **Server-side anchor validation.** Jollimo's current `/note` route accepts
   client-supplied `from`/`to`/`quote` and stores them. The migration helper
   `lib/selector.mjs` exists, but the live write path does not re-resolve the
   unit or verify the quote against the canonical text. Hulu validates range,
   quote and hashes on every annotation write. **This is the main correctness
   gap in Jollimo.**
2. **Explicit stale-text handling.** Hulu stores the answer hash and quote hash;
   Jollimo's target selector stores `text_hash` but the live annotation path and
   UI do not enforce stale detection. Any edition change must produce a visible
   stale state and an explicit re-anchor/delete action, not a silently moved
   highlight.
3. **Duplicate/overlap policy in one place.** Jollimo's word renderer can show
   overlaps, and the current `/note` route treats an existing same-account,
   same-unit, same-offset note as an update. That is reasonable for reading, but
   the policy should be explicit and enforced at the database boundary
   (duplicate anchor vs intentional edit).
4. **Optional subtype vocabulary.** Hulu separates tag family from subtype and
   scopes both to a subject. Jollimo has a rich controlled tag list in
   `lib/tags.mjs` but the target `Annotation` originally had only `tag`. The
   first reader pass now adds optional `subtype` with the Hulu `literature` and
   `argument` vocabularies; the legacy lenses remain valid and the registry is
   shared by server, client and exports.
5. **Quote hash.** Hulu stores both `quote_sha256` and an answer hash. Jollimo's
   target stores the quote and unit text hash; adding a quote hash is cheap and
   makes stale/anchor verification stronger.
6. **Audit writes consistently.** Jollimo has event logging and a target
   judgment ledger, but note edits and some social mutations are not uniformly
   represented. Keep audit content-minimized (IDs/actions, not answer or note
   text).
7. **Transactions and constraints.** Hulu's SQLite marking path is not a model
   for transactions; Jollimo should enforce its anchor/mark/final invariants at
   the database and in one transaction per logical operation. Do not copy Hulu's
   lack of DB constraints.

## What not to copy

- **Rubric marks, overall comments, standards evidence and per-pupil final
  state.** These solve formal teacher marking, not reader discussion. They would
  change Jollimo from a reading room into a gradebook.
- **The teacher-only privacy model.** Jollimo's pen names and shared/private
  semantics are a product strength; Hulu's marking copy is not a model for
  Jollimo's public field.
- **Hulu's known UI gaps:** A4 UTF-16 offsets, response-0-only rendering,
  hard-coded class/rubric labels, inconsistent overlap policy between the A4 and
  old inline layer, fragile annotation-to-comment mirroring, note-edit audit
  gaps, missing export/import, and missing finish-completeness validation.
- **Stored HTML snapshots and nested `<mark>` rendering.** Jollimo's target
  `Annotation`/`Selector` and current word decoration already follow the better
  sidecar/segment approach.
- **Hulu's separate live-feedback table as a substitute for marking
  annotations.** Jollimo's discourse, messages and board notes already occupy
  that lifecycle explicitly.

## Recommendation

Keep Jollimo's model as the primary annotation design. Bring in Hulu's
correctness checklist:

1. Validate anchors against canonical unit text on every `/note` write (use
   `selectorFor`/resolved unit data, not client offsets).
2. Add explicit stale detection and a re-anchor/delete path when unit text hashes
   change.
3. Decide and enforce overlap/duplicate policy at the database boundary.
4. Use the new optional `subtype` registry (literature + argument) and consider
   `quote_sha256`.
5. Keep AI decisions in the judgment ledger; keep human and reader-authored
   annotation state separate from automated review.

If Jollimo later needs formal per-pupil marking, build Hulu's rubric/mark/final
component as a **separate optional assessment layer** referencing Jollimo's
annotations—not as a replacement for them.

## Source references

- Jollimo:
  - `lib/selector.mjs`
  - `lib/gateway.mjs` — `/note`, `/notes`, `/note-review`, `/vote`, `/reply`
  - `lib/tags.mjs`, `lib/learning.mjs`, `lib/review.mjs`
  - `rebuild-src/public/reader-app.js` — `WordRegistry`
  - `docs/ONTOLOGY-V2.md` — Annotation/Selector, Claim/Verdict, Judgment
- Hulu:
  - the supplied *Marking and annotation component — full specification*
  - `D:\HuluRust` commit `d1828c9`
