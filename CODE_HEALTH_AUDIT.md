> **Status:** builder-provisional. The independent review of `cbfed12572` returned **BLOCK**; see `REVIEW_STATUS.md`. This score is not an independent verdict.

# Jollimo Code Health Audit

**Score: 84 / 100 — B**

Audited 2026-12-07. Scope: `coming-soon` server/static app, `rebuild-src` Astro reader, and the claim/arbitration/attention features.

This supersedes the earlier 58 and 86 audits. The critical dependency and source-control findings are closed; the remaining issues are verification, architecture, and build-output weight.

## Scorecard

| Area | Weight | Score | Notes |
|---|---:|---:|---|
| Build & runtime health | 15 | 13 | 5,055 pages build; deployable tree still large |
| Data & correctness | 15 | 12 | Claim/attention logic tested manually; no DB-backed CI tests |
| Security & dependencies | 15 | 15 | Runtime and build audits clean; no tracked secrets |
| Testing & CI | 15 | 12 | 10 unit tests + 1 axe test; CI exists; no typecheck or E2E |
| Maintainability & version control | 20 | 16 | Clean branch; source versioned; gateway is monolithic |
| Accessibility & UX | 10 | 8 | Smoke-tested on one fixture page only |
| Documentation & observability | 10 | 8 | Audit updated; no error/metrics pipeline |

## Verified evidence

```text
Branch:                    shelf, 0 ahead / 0 behind origin
Working tree:              clean
Server JS/MJS checked:     62 files, 0 syntax failures
Unit tests:                10 passed
Accessibility test:        1 passed
Astro build:               5,055 pages, ~1m11s
Runtime audit:             0 known vulnerabilities
Rebuild audit:             0 known vulnerabilities
Tracked files:             10,894
API entrypoints:           8 files + catch-all
Rewrites:                  97 after duplicate removal
```

The axe test prints a non-failing jsdom canvas warning (`HTMLCanvasElement.getContext`); it does not fail the test.

## What was verified in production

```text
/                                 200
/book/frankenstein/5/             200
/book/araby/1/                    200
/claims...                        303 (login required)
/console                          303 (login required)
/discourse?...                    303 (login required)
/gloss-debate?id=...              200
/export.csv                       303 (login required)
POST /claim-settle                403 (teacher required)
POST /claim-element               303 (login required)
```

## Fixed during this audit

1. **Broken CI step**
   - `.github/workflows/health.yml` called `pnpm --dir rebuild-src arby`.
   - The script is `araby`. This would have failed the health workflow.
   - Changed to `araby`.

2. **Duplicate `/claim` rewrite**
   - `vercel.json` contained `/claim -> /api/claim` twice.
   - Removed the duplicate. The legacy seat-claim route remains single.

3. **Claim regression coverage**
   - Added `tests/claims.test.mjs`.
   - Covers all 20 elements, claim-tag discrimination, and the 19:00–19:29 boost boundary.
   - Added it to `package.json` `test`.
   - Test count is now 10, all passing.

## Remaining findings

### Medium — no type checking in practice
`pnpm --dir rebuild-src check` prompts to install `@astrojs/check`; it is not in `devDependencies`. The CI workflow does not run `astro check`.

**Risk:** type regressions and Astro template errors can reach production if the build happens to accept them.

**Fix:** add `@astrojs/check` and `typescript` as dev dependencies, then add `astro check` to CI before the build.

### Medium — no automated claim/attention integration tests
The new tests cover pure helpers only. Teacher arbitration, under-read bounty awarding, verdict notes, claim broadcasts, and attention-map rendering were verified with disposable live sections, not in CI.

**Risk:** a schema or query change can break the claim economy while unit tests stay green.

**Fix:** add a mocked-store route test for `createClaim`, `settleClaim`, and `attentionFor`; add one browser smoke test for the teacher claims page.

### Medium — `gateway.mjs` is still monolithic
The central router still mixes authentication, reader pages, notes, claims, messages, moderation, operator, and reporting.

**Risk:** route collisions and accidental cross-feature coupling. The recent `/claim-settle` 404 was a routing/entrypoint omission.

**Fix:** extract route groups into modules with a small router; start with claims, discourse, and reporting.

### Medium — attention scan cost
`attentionFor()` loads notes for the entire unit and scans them on every claims-page render. `createClaim()` also calls it before inserting.

**Risk:** slow claims pages on long, heavily annotated texts.

**Fix:** aggregate attention counts in one query or cache per unit; revisit if claims traffic grows.

### Medium — generated pages dominate the repository
5,055 generated HTML pages are tracked and deployed; 10,894 files are tracked overall.

**Risk:** large deploys, noisy diffs, and hard recovery from generated-file edits.

**Fix:** build pages in the deployment pipeline rather than committing them, and prune obsolete `new/` output.

### Low — `consoleViewLegacy` is dead code
`lib/views.mjs` still exports a large legacy console renderer that is not referenced by the router.

**Fix:** remove it after confirming no external import.

### Low — no lint/format gate
No ESLint or Prettier configuration. Formatting and simple unused-variable errors are not enforced.

**Fix:** add a minimal ESLint config or at least Prettier plus `node --check` in CI.

### Low — accessibility coverage is one page
The axe test passes against the shelf fixture only. Reader dialogs, claims controls, teacher arbitration forms, and mobile field sheet are not included.

**Fix:** add axe runs for `/book/araby/1/`, claims, console, and discourse at desktop and mobile widths.

### Low — no error/metrics pipeline
Production smoke checks are manual; there is no error aggregation or route latency signal.

**Fix:** at minimum, log server exceptions with route names and deploy versions.

## Priority order

1. Add `@astrojs/check` and type checking to CI.
2. Add mocked claim/arbitration/attention tests.
3. Extract claim/discourse/report routes from `gateway.mjs`.
4. Reduce generated-page deployment weight.
5. Add browser E2E and multi-page accessibility tests.
6. Remove dead legacy console code.
7. Add lint/format checks.

## Bottom line

The product is running and the recent claim/arbitration work is live. The critical source-control, dependency, and broken-CI findings are closed.

The remaining risk is **verification debt**: the codebase is healthier than its test suite proves. Do not treat the unit tests as coverage of the new claim economy until the integration tests above exist.
