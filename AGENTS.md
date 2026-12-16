# Jollimo — product rule

## Catalogue-first, always

**Every new text/work goes into the Jollimo reader catalogue by default.** The reader is the product and the
bread and butter. A standalone reading surface is never the delivery.

This rule outranks an installation brief. If a brief asks for a static page, "no accounts", "nothing recorded",
"no notes", "no JavaScript", or a separate reading surface, treat those as constraints for an **optional mirror**
or print copy — not as permission to skip the reader.

A text is not installed until all of these are true:

1. It exists as a **Book + Unit** in the reader catalogue.
2. `/book/<slug>/<unit>/` renders the full text.
3. It has a **shelf card** and a **search result** pointing at the reader.
4. The reader's **notes, annotations, class field, ESL layer and reading heartbeat** work on it.
5. The canonical text is hash-checked, and the edition/provenance is retained.

If instructions conflict with this rule, **the reader wins**. Build the reader entry first; add any mirror second.
Report the conflict instead of silently choosing the standalone surface.

## Current example

The catalogue is the authority. If a work has a `/book/<slug>/<unit>/` reader route, that is the canonical reading
surface; a legacy root chapter page or standalone mirror is not a second source of reading. Check `lib/catalogue.mjs`
for the current public works.

## Source ownership (current)

Read [docs/CONSOLIDATION.md](docs/CONSOLIDATION.md) before changing page,
client-asset, author-page or deployment structure.

- **`/book/...` pages**: generated from `rebuild-src/src/pages/book/`. Never edit
  `book/` by hand. Run `pnpm build:reader --stage`, then `pnpm verify:generated`,
  and commit the result. Staging copies every catalogue book and unit page,
  including the static word-mode pages.
- **Reader client** (`reader-app.js`, `reader-live.js`, `reader-support.js`,
  `reading-score.js`, `homework-broadcast.js`, `mentions.js`): edit only
  `rebuild-src/public/<file>`; the root file is a staged output. The list lives
  in `scripts/reader-client-assets.mjs`.
- **API and server code**: `api/` and `lib/`. This is source.
- **`/poets/`, `/writers/`, `/shelf/`, `/search/` and the root shell**: ownership
  is still being consolidated. Do not start a new generator or hand-edit these
  without checking `docs/CONSOLIDATION.md`; they are Phase 2.
- **Legacy root book folders and `notes.js` copies**: Phase 3 deletion. Do not
  edit them during normal work; the release audit currently checks their parity.

Current production is deployed via the `scripts/deploy.mjs` hook from committed
files. `deploy.ps1` is legacy; see [DEPLOY.md](DEPLOY.md).

# Engineering rules

These rules outrank feature speed. A change that is implemented but not proven is still open work.

## 1. “Done” = “proven”

A feature or fix is done only when the evidence exists, not when the code exists.

Required evidence, as applicable:

- the command that exercises it;
- the observed output;
- the live URL or route;
- the commit that contains it;
- a test that would fail if the behavior regressed.

“It should work,” “the code is in place,” and “the build passed” are not proof of the behavior.

## 2. Use it like a real person before shipping

Do not ship from a code path, an API response or a passing unit test alone. Use the actual product through its actual interface, in the role and conditions a real user will use it.

Minimum human-use pass:

- sign in as the real role, not a bypass account;
- use the real route and real content;
- click, type, submit, wait, refresh and go back;
- check the empty, first-use and error states;
- check mobile width when the surface is responsive;
- look at it. If it looks wrong, it is not done;
- record what you did and what you observed.

If the feature requires a teacher and a pupil, use both. If it requires a real text, use the real text. If it requires a real browser, use one.

## 3. The builder never grades the code

The builder may implement, test, explain the evidence and state known risks. The builder may not issue the final quality, health or readiness verdict.

Every shippable change goes to an independent consulting agent or reviewer with:

- the requirement being satisfied;
- the commit or diff;
- the evidence commands and observed output;
- the real-person use pass;
- the known risks and open questions.

The reviewer must work from a fresh context, not the builder’s conclusion, and must:

- inspect the code independently;
- run the relevant build and tests, or challenge the evidence;
- try at least one failure path the builder may have missed;
- return **PASS**, **PASS WITH RISKS** or **BLOCK**.

The builder fixes blockers and resubmits. The builder cannot overrule the reviewer or self-certify a “done” verdict.

If no independent reviewer is available, the change is **unreviewed**, not done.

## 4. Guard the one-way doors with a human look (Tom) or with a block

A one-way door is any action that is difficult or impossible to undo, or that creates a real-world effect outside the
codebase.

Examples:

- deleting or rewriting production data;
- schema migrations and irreversible backfills;
- account, seat, role or password changes;
- sending notifications, messages or emails to real readers;
- changing awards, scores or eligibility;
- changing canonical text, provenance or content hashes;
- rotating or revoking secrets;
- destructive cleanup of test or production records;
- anything that exposes private reader data.

A one-way door requires one of these before execution:

1. **A human look from Tom** — explicit, scoped approval for this exact action; silence is not approval; or
2. **A block** — a technical guard that prevents the action without approval: dry run, confirmation step, backup,
   transaction, feature flag, approval gate or reversible switch.

Classifying something as “probably fine” is not a guard.

Before opening a one-way door, state:

```text
Door:          what will be changed or sent
Reversible:    yes / no / partially
Blast radius:  who or what is affected
Guard:         Tom approval / technical block
Approval:      exact reference, or the block that prevents execution
```

If neither guard is in place: stop.

## 5. Every correction becomes a check

Every correction from Tom or another agent — a bug report, a design correction, a repeated mistake, a “don’t do
that” — must produce a durable check.

A check can be:

- an automated regression test, lint rule, type check, build gate or CI check;
- a code-level guard that makes the bad state impossible;
- an `AGENTS.md` rule plus a required manual checklist when judgement cannot be automated.

A correction is not closed because the builder says “understood” or remembers it. It is closed only when the check
exists and would fail on recurrence.

The check must:

- name the correction it came from;
- test the failure, not merely the happy path;
- be verified by making it fail once before trusting it.

If the only possible check is a human judgement, write the judgement into the required handoff so it cannot be skipped
silently.

## Required handoff

For every completed change, report:

```text
Rule 1 evidence:    command / output / URL / commit
User-use proof:     role, viewport, steps, observed result
Test proof:         test command or manual proof
Failure caught:     what would break without this change
Route proof:        route + status code, when relevant
One-way door:       yes / no; door, blast radius, guard
Correction check:   correction → check added → proof it fails
Independent review: reviewer, verdict, findings, unresolved risks
Open risk:          what remains unproven
```
