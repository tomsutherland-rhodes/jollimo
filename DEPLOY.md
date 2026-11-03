# Deploying Jollimo

Jollimo has two modes:

- **Local demo** — no environment variables; data stays in `localStorage`.
- **Cloud workspace** — Supabase Auth + Postgres + Realtime, with Stripe settlement and Resend invitations.

The production target is Vercel `sin1` and Supabase `ap-southeast-1`. Nothing below touches the existing `jollimo.com` deployment or DNS until the cutover is explicitly approved.

## 1. Supabase

1. Create a project in **Singapore (`ap-southeast-1`)**.
2. Open the SQL editor and run [`supabase/schema.sql`](supabase/schema.sql). It creates the tables, RLS policies, triggers, ownership-transfer function, billing ledger and Realtime publication.

   **An existing project needs only the delta.** `supabase/tasks.sql` adds the day surface's table (tasks, its policies, the two link rules and the realtime publication) without touching anything else. New projects get it from the baseline.

   **The baseline is single-shot.** Postgres has no `create type if not exists`, and the script guards none of its types, tables, indexes, triggers or policies — so a second run fails immediately with `42710: type "date_mode" already exists`. If it stops part-way, or you need to re-apply it, run [`supabase/reset-public.sql`](supabase/reset-public.sql) first and then the baseline once. That reset drops everything in `public`: on a new project it is only the half-applied baseline; on a live project it is the data.
   **Privileges are part of the baseline.** Supabase only grants the Data API roles access to new tables when *Automatically expose new tables* is on, and newer projects ship with it off. `schema.sql` therefore grants the privileges itself — without them the tables exist, the key is valid, and every request answers 401. RLS is still the boundary; the grants only let a caller address the table.
3. In **Authentication → URL Configuration**, set:
   - Site URL: the preview/production URL
   - Redirect URLs: `https://<host>/auth/callback`
4. Enable the email provider and Google if required.
5. Copy the project URL, anon key and service-role key. The service-role key is server-only — never put it in a `NEXT_PUBLIC_*` variable.

## 2. Environment

```bash
cp .env.example .env.local
```

Required for cloud mode:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Stripe:

```bash
STRIPE_SECRET_KEY=
STRIPE_PRICE_ID=
STRIPE_WEBHOOK_SECRET=
```

Resend:

```bash
RESEND_API_KEY=
RESEND_FROM=Jollimo <hello@your-verified-domain.com>
```

Verify the sending domain in Resend before inviting anyone.

## 3. Run locally

```bash
pnpm install
pnpm dev:wasm   # this machine; or pnpm dev where native SWC works
```

Open `/api/health` and check:

```json
{"mode":"cloud","integrations":{"supabase":true,"stripe":true,"resend":true}}
```

## 4. Stripe webhook

Create a webhook endpoint at:

```text
https://<host>/api/stripe/webhook
```

Subscribe to:

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`

Copy the signing secret into `STRIPE_WEBHOOK_SECRET`. The webhook uses the service-role Supabase client and records each event in `stripe_events` for idempotency.

## 5. Vercel

1. Import the `web` directory as the project root.
2. Add all environment variables above to Preview and Production.
3. The repository's `vercel.json` pins the function region to `sin1`.
4. Deploy a **preview** first. Do not attach `jollimo.com`.
5. Run the smoke test on the preview:
   - sign in by magic link
   - create a single-date event and a range event
   - invite an organiser and accept the Resend email
   - add a custom role and a responsibility
   - confirm the 10-organiser cap
   - complete a Stripe test checkout and check `/billing`
   - confirm the webhook updates `billing_accounts`
6. Only after sign-off, point the domain at the Vercel project and update `NEXT_PUBLIC_APP_URL`.

## 6. Checks

```bash
pnpm typecheck
pnpm test:e2e
pnpm test:schema
pnpm test:rls
pnpm build:wasm   # this machine
```

The SQL tests use PGlite and a Supabase-style JWT claim; they do not replace a live Supabase smoke test.

## Rollback

Vercel keeps prior deployments. The existing `jollimo.com` deployment and DNS stay untouched, so a preview can be abandoned without affecting production.
