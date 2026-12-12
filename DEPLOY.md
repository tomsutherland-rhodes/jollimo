# Deploying this site

## How it publishes

The live site is `jollimo.com`, served by the Vercel project **`coming-soon`**.

The published static reader is built on this machine, not by Vercel. The release command is:

```powershell
.\deploy.ps1
```

That script:

1. runs `pnpm build:reader --stage`;
2. rebuilds the Astro pages with `PUBLIC_APP_ROOT=true`;
3. checks every generated stylesheet and script reference;
4. stages the windowed reader pages and reader scripts;
5. uploads the working tree with the Vercel CLI.

A plain `git push` updates source only. It does not regenerate the reader pages.

## What is in Git

Source and tests are committed. Generated reader HTML, `_astro` assets and the root
`reader-app.js` / `reader-live.js` copies are build artifacts and are not part of the
source commit.

Do not hand-edit generated pages. Change the Astro/reader source and rebuild.

## Network

Node's `fetch` cannot reach `api.vercel.com` directly from this machine. The deploy
script sets:

```text
NODE_USE_ENV_PROXY=1
HTTPS_PROXY=http://127.0.0.1:3213
HTTP_PROXY=http://127.0.0.1:3213
```

The Vercel CLI is invoked with `npx --offline` so it cannot stall on registry access.
If the tunnel is down, `.\deploy.ps1 -Direct` bypasses it.

## Useful switches

```powershell
.\deploy.ps1 -SkipBuild     # upload existing staged files only
.\deploy.ps1 -Attempts 8    # more network retries
```

## Rules

- **Never commit `.env.local`.** It holds the Vercel token. It is gitignored.
- **Never point production at `main`.**
- **Never commit generated reader output.** Rebuild it.
- The generated site is checked for missing `_astro`, stylesheet and script references
  before upload; a missing asset fails the release.
- If a generated page is wrong, fix the source under `rebuild-src/`, not the page.
