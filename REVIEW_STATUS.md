# Independent review status

**Review verdict on `cbfed12572`: BLOCK.**

The reviewer identified three authorization defects in the claim economy:

- reserved claim/verdict tags writable through `/note`;
- votes/challenges authorized against the supplied section rather than the claim’s section;
- closed claims and identical-anchor challenges accepted, with challenge points paid on filing.

These were treated as blockers, not style issues.

## Fixes applied in the working tree

- `/note` rejects `claim:`, `challenge:` and `claim-verdict:` tags, including attempts to patch an existing reserved note.
- Verdict rows are accepted only when authored by the section teacher and `shared === false`; latest verdict wins deterministically.
- All claim write routes use strict section lookup; no fallback to the first section.
- Vote and challenge targets must match the supplied section **and** unit.
- Challenges reject closed claims, identical anchors and duplicate challenges against the claim’s own section.
- The immediate +2 challenge filing award was removed; the challenge award is paid only when the challenge is upheld.
- The console filters claim/challenge rows to current section members.
- Attention counts only shared, unheld notes and paginates.
- Notification links include the section.
- Added unit/source checks for reserved tags, section isolation, challenge status, identical anchors and route entrypoints.

## Evidence

```text
18 unit/source tests passed
0 failed
```

Database-backed integration tests were not run. Running them requires a disposable live section and destructive cleanup, which is a one-way door under the project rules and needs Tom’s explicit approval plus credentials.

## Status

The blockers are **implemented but not independently re-reviewed**. This build must remain blocked until:

1. the reviewer re-checks the exact diff;
2. the database-backed authorization tests are run against a disposable section;
3. the reviewer returns a new verdict.

Do not treat the builder’s fixes as a cleared review.
