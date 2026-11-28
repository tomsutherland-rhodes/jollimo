# Jollimo — on ice

**Frozen 29 November 2026 at commit `5e470f4`.** This is an archive, not a product in development. Nothing here is
scheduled to change; the point of this file is that somebody can pick it up in a year and know exactly what state it was
left in and why.

## What was built

A planning tool for events with other people: one plan, everybody in it. Five surfaces — the plan, the work, the day,
the people, the settings — with a day grid that zooms to three days and a week, a live mode for the day itself, guests
and RSVP links, date polling, invitations by link, a budget that splits each cost between the people it is for, settle-up
that records payments, calendar export, and an offline-capable day.

It is a complete, tested product. The suite in `tests/e2e/` covers 42 paths and was green against the live site at
`5e470f4`: demo and public pages always, the cloud paths when `E2E_EMAIL`/`E2E_PASSWORD` are set.

## Why it stopped

Not because it did not work. It never got past the door: **nobody could create an account**, because sign-up required a
confirmation email and the domain's mail records could not be verified with the provider. Two switches — Supabase's
"Confirm email" and the `www` certificate — sat unflipped for the whole life of the project, and every other feature was
behind them.

The full assessment is in [`spec/AUDIT-2026-11-13.md`](spec/AUDIT-2026-11-13.md), including what was broken, what was
fixed, and what was still open.

## The database is gone

The Supabase project (`oiscurcgoxlrtilqrtmo`, `jollimo-app`, `ap-southeast-1`) **no longer exists**: its hostname does not
resolve and the connection pooler reports the tenant as unknown. That was discovered on 29 November 2026 while preparing
this archive.

What this means:

- **The code is intact.** Repository, bundle, and source zip are all complete and self-contained.
- **The data is not.** Three plans, their people, guests, work, day and money lived only in that database. If a copy was
  never exported, it is not recoverable from this archive.
- **The site currently serves a broken app** at `jollimo.com` — the HTML loads and every data call fails.

The schema is fully reproducible from `supabase/schema.sql`, so a fresh project can be created in minutes. The rows cannot.

## What is preserved, and where

| Thing | Where |
|---|---|
| Full git history, every branch and tag | `archive-2026-11-29/jollimo-all-refs.bundle` |
| Source at the frozen commit | `archive-2026-11-29/jollimo-source-5e470f4.zip` |
| The repository itself | `github.com/tomsutherland-rhodes/jollimo` (private) |
| Database schema | `supabase/schema.sql` (baseline, plus the deltas beside it) |
| Tests | `tests/e2e/` — 42 paths |
| Design decisions and conventions | `spec/` |

## The domain

`jollimo.com` is registered and its DNS is administered at **GoDaddy** (`ns41/ns42.domaincontrol.com`). Both the apex and
`www` point at Vercel's anycast addresses, which are shared across every project — so the domain is routed by Vercel's
domain assignment, not by the DNS records.

To move it to another project, the DNS does **not** need to change:

1. Vercel → the Jollimo project → Settings → Domains → remove `jollimo.com` and `www.jollimo.com`.
2. Vercel → the new project → Settings → Domains → add `jollimo.com` (and `www`, redirecting to the apex).

Jollimo itself then remains reachable at its own `*.vercel.app` address until that project is deleted.

## How to thaw it

1. Create a new Supabase project and run `supabase/schema.sql` against it.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel (and in `.env.local` for local work).
3. Remove `"git": { "deploymentEnabled": false }` from `vercel.json`, or turn auto-deploy back on in the project settings.
4. Turn **Confirm email off** while the mail records are unverifiable, or verify the sending domain first.
5. `pnpm install && pnpm dev`. The suite runs with `BASE_URL=… pnpm test:e2e`.

## What was still open when it stopped

- Sign-up was blocked by confirmation email; `www` had no certificate.
- A private plan's page returns 200 with "this plan isn't shared" rather than 404 — deliberate, and noted in the audit.
- The workspace reloads fourteen queries after structural changes; the day, budget and work patches avoid it, but
  creating a plan still pays for a full load.
- Debug routes `/api/whoami` and `/api/invite-doctor` were removed in the audit follow-up.
- The Stripe integration was never enabled (`stripe: false`). The product was heading for free.
