# Jollimo app

Local-first build of the signed-off Jollimo specification (Revision C).

## Run

```bash
cd web
pnpm install
pnpm dev
```

Open <http://localhost:3000>.

With no Supabase keys the app runs a seeded demo workspace in `localStorage`. **Reset demo** restores the seed.

With Supabase keys, the app loads a signed-in cloud workspace and reads/writes the normalized tables in `supabase/schema.sql`. The local demo is the fallback.

Deployment steps: [`DEPLOY.md`](DEPLOY.md).

## Production wiring

- Apply `supabase/schema.sql` in a Singapore Supabase project.
- Copy `.env.example` to `.env.local` and fill in Supabase, Stripe and Resend.
- `supabase/schema.sql` contains the Postgres/RLS baseline, including invitations, billing accounts and Stripe event idempotency.
- `.env.example` lists the Supabase, Stripe and Resend variables.
- `middleware.ts`, `/signin`, `/auth/callback` and `/signout` are Supabase Auth scaffolding (magic link + Google).
- `/billing` and `/api/stripe/*` implement Stripe Checkout, Billing Portal and signed webhooks when `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` and `STRIPE_WEBHOOK_SECRET` are set.
- `/api/invitations` sends Resend invitations and `/invite/[token]` plus `/api/invitations/accept` handle acceptance when Supabase is connected.
- The current UI still runs on the local demo store. Live invitations and billing are gated and inactive until the production Supabase adapter replaces the local store.
- The current build deliberately does not send live email or money without those keys and the cloud adapter.

## Scripts

- `pnpm dev` — local app
- `pnpm dev:wasm` — local app using the WASM SWC fallback (for this macOS environment)
- `pnpm build` / `pnpm build:wasm` — production build
- `pnpm typecheck` — TypeScript
- `pnpm test:e2e` — Playwright
- `pnpm test:schema` — executes the Supabase SQL in PGlite and checks bootstrap, ownership transfer and the 10-member cap
- `pnpm test:rls` — applies Supabase-style JWT claims and tests tenant isolation, capabilities and invitation guards
