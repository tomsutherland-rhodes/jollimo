# Supabase baseline

This directory holds the production database baseline for Jollimo. The local app in `web/` currently uses `localStorage`; this SQL is the target for a Supabase project in **Singapore (`ap-southeast-1`)**.

## Apply

1. Create a Supabase project in `ap-southeast-1`.
2. Run `supabase/schema.sql` in the SQL editor (or through the Supabase CLI).
3. Set the values in `web/.env.example` in Vercel and locally.
4. Switch the app data layer from `web/lib/store.tsx` to the Supabase adapter described in the specification.

## Auth

- Magic link and Google OAuth are enabled in Supabase Auth.
- `handle_new_user()` creates a profile on first sign-in.
- RLS is enabled on every table. `has_capability(event_id, capability)` is the single permission gate used by policies.

## Guardrails included

- Single/range date constraints.
- 10-organiser cap including the owner.
- Owner membership cannot be deleted without transferring ownership.
- Owner role cannot be deleted or demoted.
- Owner-only event delete.
- Stripe tables are service-role only; no card data is stored.

## Not yet wired here

- Stripe Checkout / Billing Portal and webhook handlers.
- Resend invitation delivery.
- Email acceptance flow for invited users (manager-only `event_members` insert means acceptance must use a service-role server function).
- Realtime subscriptions.

These are deliberately left as production integration work; the local demo does not send email or money.
