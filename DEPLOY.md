# Deploying this site

## Current production path

The live site is `jollimo.com`, served by the Vercel project **`coming-soon`**.
Production is currently deployed from the Git branch **`shelf`** through the
manual Vercel deploy hook:

```powershell
node scripts/deploy.mjs
```

`scripts/deploy.mjs`:

1. requires branch `shelf`, a clean tracked working tree, and HEAD pushed to
   `origin/shelf`;
2. runs `scripts/audit-release.mjs`;
3. runs `scripts/build-reader.mjs --check` to compare a fresh build with the
   catalogue pages in the repository;
4. posts to the Vercel deploy hook for the project.

`vercel.json` disables Vercel's Git auto-deploy, so a normal `git push` updates
the source branch but does not trigger a production deployment. The project has
no Vercel build command: the static pages and reader client files committed on
the branch are what production serves. That is why generated output is still
tracked in Git during the consolidation (see
[docs/CONSOLIDATION.md](docs/CONSOLIDATION.md)).

## Building the reader from source

Reader page source is under `rebuild-src/src/`. Reader client source is under
`rebuild-src/public/`:

- `reader-app.js`
- `reader-live.js`
- `reader-support.js`
- `reading-score.js`
- `homework-broadcast.js`
- `mentions.js`

The list is defined once in `scripts/reader-client-assets.mjs`.

From the repository root:

```powershell
pnpm build:reader --stage
```

That runs the Astro build, checks every generated stylesheet/script reference,
and stages:

- every catalogue `/book/...` book and unit page into `book/` (both windowed
  and static word modes);
- the reader client files into the repository root;
- `_astro` assets into `_astro/`.

The Astro build needs the local book corpus and the generated
`rebuild-src/src/data/books.json`. If that file is missing, point
`JOLLIMO_BOOKS` at the corpus and run `rebuild-src/scripts/build-content.mjs`
first (see `rebuild-src/README.md`). The corpus is currently external to this
repository; moving it into the repository is Phase 4 of the consolidation plan.

After building, commit both the source change and the generated output. Build
and audit before every commit that changes generated pages or client assets.

## Release check

```powershell
pnpm audit:release
```

This checks that every catalogue book, reading unit and author page exists, that
every reader client file at the root matches `rebuild-src/public/`, and that
every legacy `notes.js` copy matches `lib/notes.js`.

To prove the committed `/book` pages are current with the Astro source:

```powershell
pnpm verify:generated
```

That runs a fresh Astro build and compares every catalogue book and unit page
with the repository root. It needs the same local corpus as the build until
Phase 4 moves the content into the repository.

`node scripts/deploy.mjs` runs both the audit and the generated-page check
automatically before posting the deploy hook.

## Legacy path

`deploy.ps1` is the old local build plus Vercel CLI upload path. It is not the
current production path and is being retired in Phase 4. Do not use it for
production.

## Rules

- **Never commit `.env.local`.** It holds local deployment credentials.
- **Never point production at `main`.**
- **Do not hand-edit generated files.** Change the Astro/reader source and
  rebuild. Generated files currently in Git are deployment artifacts, not
  source.
- The release gate checks reader client parity with `audit-release.mjs` and
  book-page freshness with `build-reader.mjs --check`; keep both in sync.
- Vercel Hobby deployment storage is limited; batch deployments rather than
  deploying every small commit.
- If a generated page is wrong, fix the source under `rebuild-src/`, not the page.
