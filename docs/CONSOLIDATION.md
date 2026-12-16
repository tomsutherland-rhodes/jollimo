# Source-of-truth audit and consolidation plan

**Snapshot:** 2026-12-16, branch `shelf` (HEAD `f08e71e336`; production is the
`4734ebce51` deployment).  
**Scope:** the static site, the Astro rebuild, the reader client, author pages,
legacy root pages, build and deployment. The API and database application code
are in scope as deployment inputs, not as a rewrite target.

## Implementation status

**Phase 0 — done (2026-12-16).** `DEPLOY.md` now describes the current hook
deployment; `deploy.ps1` is marked legacy; `AGENTS.md` has a current source map;
the release audit and tests compare every staged reader client file and every
legacy `notes.js` copy.

**Phase 1 — done (2026-12-16).** `reading-score.js`, `homework-broadcast.js` and
`mentions.js` were moved into `rebuild-src/public/`; the shared list in
`scripts/reader-client-assets.mjs` is used by the build, the release audit and
the tests. Root copies remain staged outputs until Phase 4.

**Generated-page staging fix — done (2026-12-16).**
`scripts/build-reader.mjs --stage` now copies every catalogue book and unit
page, not only the windowed pages. The stale static pages are reconciled.
`pnpm verify:generated` (and `scripts/deploy.mjs`) now builds the reader and
compares all 5,784 catalogue pages against the repository root before a deploy
is allowed to trigger. The deploy script also requires branch `shelf`, a clean
tracked working tree, and HEAD already pushed to `origin/shelf`.

**Phases 2–5 are not started.** The audit below records the baseline; the
Phase 0/1 changes above close the reader-client and `notes.js` parity gaps.

## Bottom line

Jollimo currently has two editable project roots and two build/deploy paths. The
current deployed artifact works, and the incident review of 14 December explains
how it got this way: generated pages are committed because production was switched
to a Git deployment hook that only sees committed files. That is a reasonable
recovery measure, but it is not a stable source-of-truth model.

The target is:

- **one editable source tree** for every public page and client asset;
- **one build command** that produces the public artifact;
- **one deployment path**, with the artifact built before it is published;
- **generated files and source never mixed** in day-to-day edits;
- **no hand-maintained copies of shared client files**.

The migration should be incremental. Do not remove committed generated files until
a clean-checkout build and the chosen deployment path are proven.

## Verified baseline (before Phase 0/1)

This section records the audit baseline; see Implementation status above for
what changed on 2026-12-16. The remaining contradictions are intentional
evidence of the old state, not current instructions.

| Area | Current source | Current build / writer | Current deployed artifact | Issue |
|---|---|---|---|---|
| `/book/` pages | `rebuild-src/src/pages/book/[slug]/[chapter].astro` | `scripts/build-reader.mjs` (Astro build, asset check, `--stage` copy) | `book/` — **5,784 tracked HTML files**, 248.3 MB | Generated HTML is committed; `--stage` only copies pages containing `data-word-mode="window"` |
| Reader client | `rebuild-src/public/` — six files listed in `scripts/reader-client-assets.mjs` | `build-reader.mjs --stage` copies from `dist` into the repository root | Root copies of those six files | Root copies are staged outputs; parity was initially only checked for `reader-app.js`, now all six are checked |
| Other root client JS | `reading-score.js`, `homework-broadcast.js`, `mentions.js` moved to `rebuild-src/public/` in Phase 1 | None; now covered by the reader client staging list | Root copies | These were source files living in the output root during the audit baseline |
| `/poets/`, `/writers/` | Astro pages exist in `rebuild-src/src/pages/` **and** root generator scripts exist | `scripts/build-poets.mjs` / `build-writers.mjs` write root pages and skip existing pages; `package-root.mjs` copies Astro output, but is not called by the current deploy path | 77 poet and 80 writer pages tracked | Ownership is ambiguous; the active writer and the Astro source are not the same path |
| `/shelf/` | `rebuild-src/README.md` calls the shelf part of the rebuild source, but there is no shelf route under `rebuild-src/src/pages/` | No shelf generator in `scripts/` | Root `shelf/index.html` (tracked static output) | README and tree disagree; shelf is still effectively a root-owned page |
| `/`, `/search`, `/login` | Astro pages exist in `rebuild-src/src/pages/`; root static pages also exist | `build-reader.mjs --stage` does **not** stage these | Root files | Astro output for these routes is not part of the active staging path |
| Legacy root book pages | Old root-level HTML | No current generator found | 890 `chapter-*.html` files across 565 root folders, plus 571 other root `index.html` files | Duplicate old route family; still shipped |
| `notes.js` client | `lib/notes.js` | No generator in the current scripts | **566 tracked copies**, one per legacy root folder, all currently byte-identical to `lib/notes.js` | Drift risk; no parity test |
| Catalogue/page data | External corpus at `C:\Users\south\Documents\40 Tooling\4 Websites\Passage Reading\books` (31.8 MB, 667 files) | `rebuild-src/scripts/build-content.mjs` produces `rebuild-src/src/data/books.json` (135 MB, gitignored) | Generated HTML is committed instead | CI cannot build the real site from a clean checkout without the external corpus |
| Author index and search data | `lib/catalogue.mjs`, `scripts/build-search-index.mjs` | root script | `search-index.json` (12 MB) and related data | Another generated artifact outside the `build-reader` path |
| API | `api/[...path].js`, `lib/` | none — deployed as a Vercel Function | same | Keep this out of the static-source consolidation |
| Deploy | `scripts/deploy.mjs` (release audit + deploy hook) and `deploy.ps1` (build + Vercel CLI upload) | both exist | Vercel project `coming-soon` | Two documented deploy paths; `DEPLOY.md` describes `deploy.ps1`, but current deployments use the Git hook |
| Generated output in Git | `book/`, author pages, root reader scripts, `_astro`, `search-index.json` | committed | production reads these committed files | `DEPLOY.md` claims generated output is not committed; the incident review and the tree say otherwise |
| CI | `.github/workflows/health.yml` | builds a **one-book fixture**, not the full site; no deploy | — | No release gate for the real full build; no deploy gate |

### Concrete release-audit gaps (baseline)

`scripts/audit-release.mjs` checks:

- every catalogue book/unit page exists at `/book/...`;
- every author page exists at `/poets/...` or `/writers/...`;
- root `reader-app.js` equals `rebuild-src/public/reader-app.js`.

It does **not** check:

- whether generated pages are current with the Astro source;
- whether `reader-live.js` or `reader-support.js` match their source;
- whether the 566 `notes.js` copies match `lib/notes.js`;
- whether the staged output is complete; `checkAssets()` in
  `scripts/build-reader.mjs` falls back to an existing root file when a dist
  reference is missing, which can hide a missing staged asset;
- whether legacy root pages still have inbound links or should redirect.

`tests/release.test.mjs` repeats the existence/parity checks, so CI can pass with
stale generated pages as long as the paths exist.

Phase 0 added parity checks for all six staged reader client files and for all
566 legacy `notes.js` copies. Still open: freshness of generated pages compared
with a fresh Astro build, the root fallback inside `checkAssets()`, and legacy
route/link ownership.

### Fresh-build evidence (2026-12-16)

A local `node scripts/build-reader.mjs` run built 5,972 pages and checked 33,183
asset references. Comparing the fresh `dist/book` output with the committed root:

- 1,019 generated `/book` pages were windowed; **1,014 differed** from the
  committed root copies and 5 were missing from the root;
- the other **4,792** fresh `/book` pages are `static`, so
  `stageWindowedReader` would not copy them at all;
- the commit-to-build freshness gap is therefore real, not theoretical.

The reconciliation commit `66012a5a3e` changed 5,074 catalogue pages (1,014
windowed + 4,060 static).

These numbers are the baseline before the staging fix. `build-reader --stage`
now covers both word modes; after the fix, `verify:generated` confirmed all
5,784 catalogue pages match a fresh build. The 27 built pages for books outside
the public catalogue (including `animal-farm`, `araby` and duplicate slugs)
remain deliberately unstaged and are still a source-data discrepancy for
Phase 2/4. This is why Phase 4 remains the gate for removing committed output.

## What is actually canonical today

For the windowed reader:

- Astro source under `rebuild-src/src/pages/book/` and components/layouts;
- reader client source under `rebuild-src/public/`;
- `scripts/build-reader.mjs --stage` writes generated output into the repo root;
- the repo root is the deployment artifact.

For almost everything else, the root is still the live source or a manually
maintained output. The root is therefore both source and target depending on the
path. That mixed rule is the underlying discipline problem.

## Target architecture

```text
coming-soon/
  api/                         Vercel Function entrypoints (source)
  lib/                         server/shared runtime code (source)
  site/                        all static UI source, Astro + legacy pages
    src/pages/                 book, poets, writers, shelf, search, home, legacy routes
    src/components/
    src/lib/
    public/                    shared client JS/CSS/images
    content/                   source corpus (or generated compact content)
  scripts/                     build, verify, deploy automation
  tests/
  vercel.json
  docs/
```

Rules for the target:

1. `site/` is the only place a public page or client asset is edited.
2. `api/` and `lib/` remain the only home for server code.
3. `build` produces an untracked artifact; generated pages are never edited.
4. Shared client files are served once under `site/public/`; no per-book copies.
5. A route has exactly one owner: either an Astro page, an API view, or a
   permanent redirect. No route has both a root static file and an Astro source.
6. The content corpus is available to the build from the repository or a pinned
   artifact. A clean clone must be able to build.
7. Deployment runs one documented path. `deploy.ps1` and `scripts/deploy.mjs`
   cannot both be current.

Recommended final deployment shape: **Vercel builds the static site from source**
(with the corpus in the repo), or, if build time or environment makes that
impractical, **CI builds once and deploys an immutable prebuilt artifact**. In
either case the artifact is not committed.

## Migration plan

### Phase 0 — Stop new drift (half a day)

- Rewrite `DEPLOY.md` to describe the one current deploy path; mark `deploy.ps1`
  as legacy or delete it.
- Add a short ownership table to `AGENTS.md` or this document:
  - `/book/**` → Astro;
  - `/poets/**`, `/writers/**` → one chosen source (do not leave both);
  - `/shelf`, `/search`, `/` → chosen source;
  - `/api/**` → `lib/gateway.mjs`;
  - legacy root book pages → retirement + redirects.
- Extend `scripts/audit-release.mjs` and `tests/release.test.mjs` to compare
  `reader-live.js` and `reader-support.js` with `rebuild-src/public/`.
- Add a temporary parity check for all `notes.js` copies against `lib/notes.js`
  so they cannot drift while they are being removed.
- Do not hand-edit a generated file. Reader-client changes go in
  `rebuild-src/public/` first, then are staged.
- Freeze new root legacy pages and new root generator scripts.

**Exit:** one documented deploy path; generated parity checks in CI; all team
members know where to edit each route.

### Phase 1 — Make the reader client single-source (about 1 day)

- Move the non-stageable root client sources (`reading-score.js`,
  `homework-broadcast.js`, `mentions.js`, and any other shared reader scripts)
  into `rebuild-src/public/` and stage them with the reader scripts.
- Change the workflow so root copies are outputs only. `reader-app.js`,
  `reader-live.js`, `reader-support.js` are the first ones to enforce.
- Build from a clean working tree and confirm the generated root files match the
  build output.
- Do not start deleting root copies until the deployment path in Phase 4 uses
  the build output.

**Exit:** editing a reader script in one place is sufficient; generated root
copies are reproducible from `rebuild-src/public/`.

### Phase 2 — Put author, index and search pages under one owner (1–2 days)

- Pick Astro as the source for `/poets/`, `/writers/`, `/search/` and the root
  index, unless there is a concrete reason not to.
- Make `scripts/build-reader.mjs --stage` stage all generated directories — or,
  better, make the build output the deployment root.
- Remove or archive `scripts/build-poets.mjs` and `scripts/build-writers.mjs`
  from the active path. Their `if exists: skip` behaviour makes stale pages
  invisible.
- Remove the root fallback in `checkAssets()` once staging is complete.
- Compare the current root author pages with the Astro output before deleting
  either; preserve any page that is genuinely still better.

**Exit:** each author page and index/search route has one source and one build
path; no skipped generated pages.

### Phase 3 — Retire legacy root routes (1–2 days)

- Inventory links and hits for the 890 root `chapter-*.html` pages and the
  duplicate root `index.html` pages.
- Add permanent redirects from legacy root chapter URLs to
  `/book/<slug>/<unit>/` (and root book index URLs to `/book/<slug>/`).
- Delete the legacy root page folders and the 566 `notes.js` copies once the
  redirects pass.
- Remove the temporary `notes.js` parity check when the copies are gone; the
  current test deliberately requires at least one copy while they exist.
- Keep `/classic/` only if it is still required; otherwise retire it too.
- Re-run navigation and link checks; there should be no 404s.

**Exit:** the old root route family is either redirected or explicitly retained,
never both. Shared `notes.js` exists once.

### Phase 4 — Reproducible build and one deploy path (2–4 days)

This is the gating phase. Choose one:

**Option A — Vercel builds from source (recommended if the build runs on Vercel).**
Vendor the source corpus into the repository (the corpus is about 31.8 MB; the
generated `books.json` is 135 MB and need not be committed). Add one root build
command that builds the Astro site and stages all static output. Configure Vercel
to run it and serve the generated output plus `api/` and `lib/`. Re-enable the
intended Git deployment path. Stop committing generated HTML and client copies.

**Option B — CI/local builds a prebuilt artifact.**
Vendor the corpus, run the build in CI, and upload the resulting artifact with
the Vercel CLI (`vercel deploy --prebuilt`). Generated files remain untracked.
The release audit must run against the artifact before upload.

Either option requires:

- content in the repo (or a pinned, versioned artifact);
- a full build from a clean clone;
- removal of `book/`, generated author pages, root reader copies, `_astro` and
  `search-index.json` from Git after the clean build is proven;
- updated `.vercelignore` and deployment documentation;
- one deploy command only.

**Exit:** `git clone` + install + build reproduces production static output; no
generated file is tracked; one deploy path exists.

### Phase 5 — Guardrails (ongoing)

- CI runs unit tests, a full real build, release audit, link/404 checks, and
  either deploys or verifies the artifact.
- Production deploys only from CI or a clean build; no deploy from an uncommitted
  working tree.
- Keep generated output out of Git after the build is reproducible.
- Revisit deployment frequency and Vercel deployment retention: full-site
  deployments are large, and the Hobby deployment-storage limit is a real
  operational constraint.
- Periodically check for duplicate shared files (`notes.js` and client scripts)
  and route-level ownership.

## Acceptance criteria for “consolidated”

- Fresh checkout builds every public route without local paths.
- No generated file is tracked, and no generated file is hand-edited.
- `/book`, `/poets`, `/writers`, `/shelf`, `/search` and the root have one source
  each.
- `reader-app.js`, `reader-live.js`, `reader-support.js`, reader extras and
  `notes.js` exist once in source and are staged once.
- Legacy root routes redirect to `/book/...`; no live 404s.
- CI passes from a clean clone and is the only deploy gate.
- `DEPLOY.md` matches what actually happens.

## Decisions to make before Phase 4

1. **Build host:** Vercel Git build (Option A) or CI/local prebuilt upload
   (Option B)?
2. **Content ownership:** vendor the 31.8 MB source corpus into the repo, or
   pin it as an immutable artifact? (Do not commit the 135 MB generated
   `books.json` if avoidable.)
3. **Legacy home:** is `/classic/` still required? Are any root chapter pages
   still bookmarked by teachers?
4. **Author pages:** prefer Astro output or the current root pages? Pick one
   before deleting the other.
5. **Vercel tier:** whether the project stays on Hobby (deployment storage and
   Active CPU limits) or moves to Pro before consolidating deployment frequency.

## Suggested first slice

If work starts immediately, do Phase 0 plus Phase 1 only:

1. fix the deployment documentation and mark the stale path;
2. add parity tests for `reader-live.js`, `reader-support.js` and `notes.js`;
3. move the root client scripts into `rebuild-src/public/` and stage them;
4. prove a clean reader build produces the root copies.

That is small enough to review, removes the most dangerous drift, and does not
touch legacy routes or the deployment shape yet.
