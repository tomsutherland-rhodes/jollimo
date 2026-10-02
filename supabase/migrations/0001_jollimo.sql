-- Jollimo. What one event stores, and what sits around it.
-- Run this once against a fresh Supabase project (SQL editor, or `supabase db push`).
-- The app talks to these tables with the service key from the server only.

create table accounts (
  id uuid primary key,
  email text not null unique,
  name text not null default '',
  stripe_customer_id text,
  stripe_payment_method_id text,
  created_at timestamptz not null default now()
);

create table events (
  id uuid primary key,
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  type text not null,
  date date not null,
  place text not null default '',
  headcount integer not null default 0,
  purpose text not null default '',
  target numeric(12,2),
  currency text not null default 'SGD',
  hot_weather boolean not null default false,
  fee_tier text not null,
  trial_state text not null default 'trial',
  is_live boolean not null default false,
  closed_at timestamptz,
  public_token text not null unique,
  created_at timestamptz not null default now()
);
create index events_account on events(account_id);

create table seats (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  key text not null,
  person_ids text[] not null default '{}',
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (event_id, key)
);

create table people (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  name text not null,
  email text not null default '',
  role text not null,
  user_id uuid,
  token text not null unique,
  created_at timestamptz not null default now()
);
create index people_event on people(event_id);
create index people_user on people(user_id);

create table steps (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  seat_key text not null,
  stage text not null,
  title text not null,
  note text not null default '',
  due_day integer not null,
  done boolean not null default false,
  done_at timestamptz,
  source text not null default 'template',
  link text,
  decision text not null default '',
  created_at timestamptz not null default now()
);
create index steps_event on steps(event_id);

create table money_lines (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  seat_key text not null,
  title text not null,
  direction text not null,
  budget numeric(12,2) not null default 0,
  promised numeric(12,2) not null default 0,
  spent numeric(12,2) not null default 0,
  received numeric(12,2) not null default 0,
  is_fee boolean not null default false,
  is_spare boolean not null default false,
  created_at timestamptz not null default now()
);
create index money_lines_event on money_lines(event_id);

create table meetings (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  date date not null,
  title text not null,
  agenda jsonb not null default '[]',
  minutes text not null default '',
  promises jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index meetings_event on meetings(event_id);

create table guests (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  name text not null,
  email text not null default '',
  party_size integer not null default 1,
  invited_at timestamptz,
  replied_at timestamptz,
  coming boolean,
  note text not null default '',
  paid boolean not null default false,
  arrived_at timestamptz,
  token text not null unique,
  created_at timestamptz not null default now()
);
create index guests_event on guests(event_id);

create table suppliers (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  seat_key text not null,
  kind text not null default 'supplier',
  name text not null,
  email text not null default '',
  for_what text not null default '',
  brief_text text not null default '',
  brief_sent_at timestamptz,
  reply_text text not null default '',
  replied_at timestamptz,
  quote numeric(12,2),
  chosen boolean not null default false,
  token text not null unique,
  created_at timestamptz not null default now()
);
create index suppliers_event on suppliers(event_id);

create table running_order (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  time text not null,
  what text not null,
  who text not null default '',
  phase text not null default 'main',
  sort_key integer not null default 0,
  created_at timestamptz not null default now()
);
create index running_order_event on running_order(event_id);

create table shopping_lines (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  seat_key text not null,
  item text not null,
  quantity numeric(12,2) not null default 0,
  unit text not null default '',
  source text not null default 'rule',
  bought boolean not null default false,
  is_spare boolean not null default false,
  created_at timestamptz not null default now()
);
create index shopping_lines_event on shopping_lines(event_id);

create table plan_b (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  seat_key text not null,
  problem text not null,
  spare text not null default '',
  plan_b text not null default '',
  ready boolean not null default false,
  created_at timestamptz not null default now()
);
create index plan_b_event on plan_b(event_id);

create table messages (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  kind text not null,
  direction text not null,
  to_name text not null default '',
  to_email text not null default '',
  subject text not null default '',
  body text not null default '',
  link text,
  status text not null default 'logged',
  created_at timestamptz not null default now()
);
create index messages_event on messages(event_id);

create table fees (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  tier text not null,
  amount numeric(12,2) not null,
  currency text not null default 'SGD',
  agreed_at timestamptz not null,
  charged_at timestamptz,
  status text not null default 'agreed',
  stripe_payment_intent_id text,
  failure text,
  created_at timestamptz not null default now()
);
create index fees_event on fees(event_id);

-- Nothing reaches these tables from the browser. Lock them to the service key.
alter table accounts enable row level security;
alter table events enable row level security;
alter table seats enable row level security;
alter table people enable row level security;
alter table steps enable row level security;
alter table money_lines enable row level security;
alter table meetings enable row level security;
alter table guests enable row level security;
alter table suppliers enable row level security;
alter table running_order enable row level security;
alter table shopping_lines enable row level security;
alter table plan_b enable row level security;
alter table messages enable row level security;
alter table fees enable row level security;

-- The server key needs the right to read and write these tables.
-- Needed when "automatically expose new tables" is off on the project, which is the recommended setting.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
