-- 0035: the fee, and a version for the row.
--
-- TWO THINGS, and they are here together because they are both "the row needs a fact the app cannot
-- derive".
--
-- `paid_at` and its three companions record that an event was paid for, when, how much, and by which
-- Stripe session. The app derives the FREE event from how many events an account owns (lib/fee.ts), which
-- is why the rule needed no schema; but a payment is not derivable from anything, so it is stored.
--
-- `rev` is the concurrency token. Every write to a plan is read-modify-write of the whole `data` column,
-- which is fine for one person and lossy for forty guests answering an invitation in the same evening: two
-- writes that read the same version both succeed and the second silently discards the first. A monotonically
-- increasing counter is what lets a write say "only if this is still the row I read".
--
-- EVERYTHING IS OPTIONAL TO THE APP. lib/store/types.ts documents absent columns as absent facts rather
-- than as rows to refuse, and these are no different: an un-migrated database keeps today's behaviour
-- (last write wins, no fee recorded) and starts protecting writes the moment this file has run. That is
-- deliberate — a migration that must land before the app works is a migration that takes the site down
-- when it is late.

alter table events add column if not exists rev integer not null default 0;

alter table events add column if not exists paid_at timestamptz;
alter table events add column if not exists fee_cents integer;
alter table events add column if not exists fee_currency text;
alter table events add column if not exists fee_session text;

-- The webhook finds an event by the session it was paid with, and only ever by an id it already holds.
create index if not exists events_fee_session_idx on events (fee_session) where fee_session is not null;

-- A paid event is the interesting minority, and the events list may want to ask "which are unpaid?".
create index if not exists events_paid_at_idx on events (paid_at) where paid_at is not null;

comment on column events.rev is
  'Incremented by every write to the plan. The compare-and-set token for concurrent writers.';
comment on column events.paid_at is
  'When the per-event fee was paid. Null on the free event, and on anything created before this column.';
comment on column events.fee_cents is
  'What was charged, in minor units: the smallest currency unit (whole yen for JPY).';
comment on column events.fee_session is
  'The Stripe Checkout session, which is how the webhook finds the event it just got money for.';
