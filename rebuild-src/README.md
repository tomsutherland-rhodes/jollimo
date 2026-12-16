# Jollimo rebuild source

This directory is the versioned Astro source for the Jollimo reader. It is the
source of truth for `/book/` pages, the shared reader client and the shared
reader styles. It also contains Astro routes for `/poets/`, `/writers/`,
`/search/` and the root, but ownership of those routes is still being
consolidated (see `../docs/CONSOLIDATION.md`); the shelf is currently a root
static page and has no Astro route here.

## Content is not stored here

`src/data/books.json` is generated from the book corpus and is intentionally
gitignored. Point the builder at the corpus:

```bash
export JOLLIMO_BOOKS="/path/to/Passage Reading/books"
pnpm install
node scripts/build-content.mjs
pnpm build
```

On Windows PowerShell:

```powershell
$env:JOLLIMO_BOOKS = "C:\path\to\Passage Reading\books"
node scripts/build-content.mjs
pnpm build
```

`JOLLIMO_CONTENT_OUT` optionally changes the generated JSON path.

## Staging the built output into the site

From the repository root:

```powershell
pnpm build:reader --stage
```

This builds the reader, checks asset references, and stages the windowed
`/book/` pages, `_astro` assets and reader client files into the repository
root. The reader client source lives in `public/`. The older
`scripts/package-root.mjs` path is not used by the current deploy.

## CI

`.github/workflows/health.yml` installs both workspaces, runs the Node test
suite, syntax-checks server JavaScript, builds a one-book fixture through
`build-content`, and runs `astro build`. The full corpus is not required for CI.

## Catalogue-first rule

Every new work enters the reader catalogue by default. The reader is the product: a standalone static page is
never the delivery, even when an installation brief asks for "no accounts", "nothing recorded", "static" or a
separate surface. Those constraints apply only to an optional mirror/print copy.

A work is installed only when it has a Book + Unit, a `/book/<slug>/<unit>/` page, a shelf card, a search result,
notes/annotations/class field/ESL, a verified text hash, and retained edition/provenance. If a brief conflicts,
the reader wins.
