# Build reproducibility

## What CI now checks

`.github/workflows/health.yml` runs the unit tests and `pnpm run audit:release`
on every push and pull request. The release audit verifies that every catalogue
book/unit page, every author page and every shared reader asset exists and that
the root copies of `reader-support.js`, `reader-outbox.js` and the other client
assets match `rebuild-src/public/`.

`scripts/deploy.mjs` still refuses to deploy unless the tracked tree is clean
and `HEAD` equals `origin/shelf`; after the Vercel hook accepts the build it now
polls `/health` until production reports the same commit SHA in
`VERCEL_GIT_COMMIT_SHA`, instead of treating an HTTP 201 as success.

## Remaining blocker: the corpus is outside git

The production reader build imports `rebuild-src/src/lib/content.ts`, which
reads a roughly 171 MB `books.json` generated from an external corpus that is
not tracked in this repository. The generated `book/` pages are tracked, so the
release audit can verify them, but `scripts/build-reader.mjs --check`
(`pnpm run verify:generated`) cannot be reproduced from a clean checkout: the
corpus file is missing there. CI therefore still builds a one-book fixture for
its Astro/accessibility check rather than the full production corpus.

Fixing this needs a product/ownership decision: either track the corpus (or a
content-addressed archive of it) with a pinned hash, or accept the tracked
generated pages as the build artifact and gate changes to them explicitly.
Until then, `verify:generated` remains a local pre-deploy check, not a CI gate.

## Other deploy notes

- Node is pinned to `>=24.0.0` and pnpm to `11.0.0` in `package.json`; CI uses
  Node 24 and pnpm 11.
- Forty-four unreferenced `_astro/*.css` files were removed from the root.
- The CSP still allows `'unsafe-inline'` for scripts and styles. Removing it
  requires nonces/hashes for the inline bootstrap scripts and styles in the
  generated pages and is not done yet.
- `robots.txt` still disallows the whole site. Whether Jollimo should be
  indexable, and whether to add canonicals/sitemaps for the slash variants, is a
  product decision.
