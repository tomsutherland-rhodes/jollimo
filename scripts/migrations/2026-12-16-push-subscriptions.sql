-- Web Push subscriptions: one row per browser/device endpoint.
-- An endpoint is re-keyed to whichever account is signed in on that browser
-- when it subscribes again (upsert by endpoint), so a shared device never
-- keeps receiving another account's alerts after a new sign-in.

create table if not exists door.push_subscriptions (
  endpoint text primary key,
  account_id uuid not null references door.accounts(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_account
  on door.push_subscriptions (account_id);
