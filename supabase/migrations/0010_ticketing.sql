-- Ticketing. Ticket tiers, orders, and individual tickets with QR check-in.
-- Stripe payment fields are included but unused until Sage wires up Connect.

create table ticket_tiers (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  name text not null,
  description text not null default '',
  price numeric not null default 0,       -- in event currency. 0 = free.
  quantity integer not null default 0,    -- 0 = unlimited
  per_person_limit integer not null default 0,  -- 0 = no limit
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (event_id, name)
);

create table ticket_orders (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  guest_id uuid references guests(id) on delete set null,
  email text not null,
  total numeric not null default 0,
  status text not null default 'pending',  -- pending, paid, refunded, cancelled
  stripe_payment_intent_id text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table tickets (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  order_id uuid not null references ticket_orders(id) on delete cascade,
  tier_id uuid not null references ticket_tiers(id) on delete restrict,
  guest_id uuid references guests(id) on delete set null,
  name text not null,            -- ticket holder name
  email text not null,           -- denormalised for quick lookup
  qr_token text not null unique, -- unique token used in the QR URL
  checked_in boolean not null default false,
  checked_in_at timestamptz,
  created_at timestamptz not null default now()
);

-- Speed up lookups on the day
create index idx_tickets_event_checked on tickets(event_id, checked_in);
create index idx_ticket_orders_event on ticket_orders(event_id);
create index idx_ticket_tiers_event on ticket_tiers(event_id);

-- RLS enabled, no policies — service-role bypasses, anon key denied (same as other tables)
alter table ticket_tiers enable row level security;
alter table ticket_orders enable row level security;
alter table tickets enable row level security;