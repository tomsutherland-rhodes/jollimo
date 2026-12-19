# Reading Boost — games layer rollout

**Status:** plan + remediation + first poetry wave + rights review · 2026-12-19  
**Universe:** `CATALOGUE` — 766 works · 5,129 units · 11,750,236 words after remediation + Rhetoric catalogue onboarding  
**Baseline:** [`docs/reading-boost/corpus-baseline.json`](reading-boost/corpus-baseline.json) · current snapshot `c744c042043c61ec3a46e1d6b5e438947d4d0a78ec14ab8f9f91b4d70db15354`  
**Remediation record:** [`docs/reading-boost/remediation-pass-1.json`](reading-boost/remediation-pass-1.json)  
**Re-run:** `node scripts/audit-game-corpus.mjs`

## The decision

Roll out **one Reading Boost game per public work**, with game length scaled to the work. Use the canonical `CATALOGUE` as the publishable universe. Do not fork a second text corpus for games.

The text check is Phase 0, not a cleanup we do after generation. No game goes live for a work with an unresolved text blocker, unresolved rights status, or unanchored game content.

## Baseline: what the first scan found

The audit is deliberately broad. These are **candidates for review**, not 2,040 confirmed errors.

**First triage pass:** [`triage-ledger.json`](reading-boost/triage-ledger.json) clears four false positives — the two mojibake candidates are intentional transliterations, the repeated first line is a title followed by the poem, and the duplicate Frost poem is an intentional standalone plus collection appearance. Effective counts after triage: **2 blockers** (the stale `animal-farm` public record and one `&amp;` HTML remnant), **126 high**, **1,332 review**, plus **576 rights checks**.

**Remediation pass 1 applied:** **704 units** had whitespace/punctuation normalisation; **103 units** across 5 Shakespeare works had 1,194 source-navigation lines removed; one `&amp;` remnant was decoded; **2,617 word counts** were corrected; `animal-farm` was marked archive. Precomputed reader blocks/lines were refreshed from the cleaned text and pages rebuilt. The post-remediation audit has **0 blockers**, **18 high** (all oversized units), **119 review** (84 Gutenberg markers, 35 duplicate unit titles) and **576 rights checks**.

**Rights review, 2026-12-19:** [`rights-review.json`](reading-boost/rights-review.json) clears **573 of the 576** `rights: unknown` works for the US public domain: 79 through explicit poets.org public-domain statements, 449 through their Project Gutenberg edition pages, and 45 through a pre-1931 publication date/source label. South Africa's life-plus-50 term clears **The Collected Poems of Roy Campbell, Volume 1** (Campbell d. 1957), **Cold Stone Jug** and the Oom Schalk Lourens story text (Bosman d. 1951) in South Africa; these are not asserted as US clearances and the 2006 edition's editorial/illustration matter is outside the story-text clearance. **All 576 rights records are now reviewed; none remain `unknown`.** The current audit is **0 blockers**, **18 high** (oversized) and **119 review** (Gutenberg markers / duplicate titles).

**Rhetoric catalogue onboarding, 2026-12-19:** [`rhetoric-catalogue-onboarding.md`](rhetoric-catalogue-onboarding.md) adds **55 works · 56 units · 2,500,670 words** across two waves from the machine-local public-domain rhetoric catalogue (strict US + China screen). Six catalogue entries were already present and skipped. Every text hash was matched against the manifest. The corpus now has **766 works**, with **0 blockers**, **40 high** (oversized units) and **163 review** findings (90 Gutenberg markers, 35 duplicate unit titles, 23 multiple-spaces, 15 space-before-punctuation). Tarbell was split into Volume One and Volume Two to stay inside the page-weight budget; no words changed.

| Signal | Count |
|---|---:|
| Catalogue works / units / words | 711 / 5,073 / 9,290,890 |
| Rights marked `unknown` (initial scan) | 576 works; 0 after review |
| Works with any non-rights flag | 380 |
| Units with any non-rights flag | 1,231 |
| Source-navigation leaks | 108 units |
| Project Gutenberg markers | 84 units |
| Word-count mismatch over 2% | 266 units |
| Space before punctuation | 546 units |
| Multiple spaces | 387 units |
| Duplicate unit titles | 35 books |
| Oversized units — over 25k words | 18 units |
| Tiny units | 14 units |
| Duplicate unit text | 1 unit |
| Duplicate first line | 1 unit |
| Mojibake candidates | 2 units |
| HTML remnants | 1 unit |
| Public data record outside the catalogue | 1 (`animal-farm`) |

### What the first scan already tells us

- **The canonical data and the catalogue disagree.** `books.json` has 721 records: 9 archive duplicates, 712 marked public, and 1 public record (`animal-farm`) that is not in `CATALOGUE`. `CATALOGUE` has 711. Games must generate from `CATALOGUE`, and the stale public record needs an explicit disposition.
- **The old text inventory is stale.** `docs/TEXTS.md` still describes 712 works / 5,030 units / 9,328,110 words. Regenerate it from the frozen catalogue snapshot before any batch is signed off.
- **Midsummer itself still exposes the problem.** All nine raw units contain navigation leakage (`Shakespeare homepage`, `| ...`), and its rights field is `unknown`. The Midsummer game used a cleaned copy. That fork is exactly what the rollout must end: one text version, checked at source, used by both reader and game.
- **Oversized units are a real authoring blocker.** For example, `robbery-under-arms` is one 210,779-word unit; `for-the-term-of-his-natural-life` is 180,546 words; `such-is-life` is 160,135. A game cannot sensibly treat those as one screen. They need internal game sections before cue authoring.
- **Mojibake, HTML and duplication are small in number** — 2, 1 and 1 candidates — so the source-level review is tractable. The 576-record rights review is now complete except for three jurisdiction/edition exceptions.

## Product shape

One engine, three edition sizes:

| Text | Game shape | Typical cues |
|---|---|---:|
| Play / drama | Whole-play prompt book, scene by scene; the Midsummer model | 8–23 |
| Prose | Prompt book across chapter/part boundaries; sectioned separately from reader-unit boundaries | 5–15 |
| Poetry | One poem, one compact prompt book | 3–8 |
| Long collections | Cue budget capped per work; selection spread across the collection | max 23 |

Working budget for the catalogue is roughly **3,000–4,000 cues**, capped at **23 per work**. The exact budget is set after the first 12-work pilot. No text gets zero cues; a work with a text blocker gets no published game until resolved.

Every game keeps the same rules:

- no grades, marks, timers, streaks or public game leaderboards;
- every cue targets an exact quoted line, anchored to a unit and text hash;
- a hint may point to a phrase, but must not invent a quotation;
- optional “Keep this line” notes use the real reader unit and word offsets;
- game completion may contribute reading time through the existing `game-session` route, but **never a mandatory redirect**.

## Gate 1 — Text integrity

### Source of truth

1. Freeze the current `books.json` hash and `CATALOGUE` membership.
2. Resolve the extra public record and archive duplicates.
3. Keep an **errata ledger** outside the source text: issue, source comparison, proposed edit, reviewer, result.
4. Never let a game-specific cleanup become the reader’s text. If a game changes a unit, the unit hash and reader page change with it.

### Three lanes

**A. Source fidelity — fix or confirm**

- Mojibake and replacement characters
- HTML entities or tags
- Duplicate text / duplicate first lines
- Missing metadata and source
- Text recorded under the wrong catalogue work

**B. Normalisation — review as a class, then apply consistently**

- Navigation leakage (`Shakespeare homepage`, `| ...`, previous/next lines)
- Gutenberg front/back matter
- Space before punctuation; multiple spaces
- Word-count metadata drift
- Unit titles that repeat or are placeholders

**C. Structure — before cue authoring**

- 18 units over 25k words need internal game sections
- 14 tiny units need a decision: intentional poem/fragment or broken extraction
- 35 books with duplicate unit titles need titles disambiguated for navigation
- 3 drama and 46 play texts need speaker/dialogue parsing checked separately from prose

### Exit gate

A work becomes **text-ready** when:

- source and rights status are recorded;
- every blocker is resolved or explicitly confirmed as a source artefact;
- every high-severity flag has a decision;
- long units have game-section boundaries;
- the canonical units have a frozen hash and the reader page is rebuilt from that same snapshot.

## Gate 2 — Game authoring

### Pipeline

1. **Segment** the work into game sections without inventing text.
2. **Select candidate lines** using structure (turn, conflict, image, voice, repetition, opening/closing), not random sampling.
3. **Draft a cue** for each candidate: annotation label, prompt, exact target quote, success note, hint.
4. **Validate mechanically**:
   - target quote exists exactly once in the section;
   - target line belongs to the named unit;
   - no duplicate targets or duplicate cue text;
   - stage count and cue order are within budget;
   - hint does not contain an invented quote;
   - word offsets for optional notes resolve against the reader unit.
5. **Review**: one editorial reviewer checks meaning and answer uniqueness; a second adversarial reviewer looks for ambiguity, two valid answers, stale text, and grading language.
6. **Playtest**: API flow, DOM click path, mobile, reduced motion, voice map, restart, and optional note handoff.
7. **Pack** with `gameId`, `bookSlug`, `version`, `textHash`, `stages`, and completion metadata.

### Platform work that must land before more than one game

The current Midsummer route is intentionally single-game. Before scale:

- Generalise `/game-session` from the hard-coded `midsummer-whole-play` / `stages >= 23` check to a registry of valid `gameId`, book, version and stage count.
- Add a game-definition registry (likely generated static packs) with version and text digest.
- Keep first-completion-per-week and reading-time credit consistent; reject invalid or stale game versions.
- Reject completion from a game whose text hash no longer matches.
- Keep `/games/...` same-origin and signed-in only for credit; no account identifiers inside the game payload.
- Add an explicit `404 / unavailable` state in Jollimo when a pack is withdrawn; the reader page must never depend on a game.

## Gate 3 — Batch rollout

| Phase | Scope | Purpose |
|---|---|---|
| 0 · Baseline | Done: corpus audit + rollout plan | Make the work visible |
| 1 · Pilot 12 | 3 plays, 3 prose, 6 poems across lengths | Calibrate prompts, review and budget |
| 2 · Genre release | 10 plays, 10 prose, 25 poems | Prove each authoring lane |
| 3 · Broad release | 50 → 150 → remainder, sized by review capacity | Reach all 745 |
| 4 · Steady state | New texts join only after text + game gates | No post-launch drift |

Every batch needs a go/no-go record:

- zero unresolved blockers;
- all high-severity flags decided;
- rights status recorded;
- 100% of packs pass schema and anchor validation;
- all playtests pass;
- batch spot-check of at least 20% by a second reviewer;
- no regression in Jollimo reader or weekly score.

## Code map

| Concern | Where it lives |
|---|---|
| Corpus data | `rebuild-src/src/data/books.json` |
| Publishable works | `lib/catalogue.mjs` → `CATALOGUE` |
| Baseline scanner | `scripts/audit-game-corpus.mjs` |
| Baseline report | `docs/reading-boost/corpus-baseline.json` |
| Game-feel & reduced-motion contract | `docs/reading-boost/game-feel.md` |
| Reading Boost QA | `npm run check:reading-boost` → `docs/reading-boost/qa-report.json` |
| Midsummer pilot | `poem-trial/` + `games/midsummer/` |
| Completion route | `lib/gateway.mjs` → `/game-session` |
| Home rollout surface | `lib/home-view.mjs` → `/games/` link and weekly card |

## Immediate next moves

1. Review the remaining 84 Gutenberg-marker units and 35 duplicate-unit-title books; these need editorial/source judgement, not blind deletion.
2. Set game-section boundaries for the 18 oversized units.
3. Rights review is complete: 573 works are US public domain and 3 are cleared in South Africa only. Keep those jurisdictions distinct.
4. Run `node scripts/remediate-game-corpus.mjs --apply` after any full `build-content` regeneration; rerun the audit.
5. Roll out the next poetry wave from the **540 eligible works**; see [`poetry-rollout.md`](reading-boost/poetry-rollout.md).
6. Keep `npm run check:reading-boost` passing before each release.
