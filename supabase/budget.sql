-- THE BUDGET.
--
-- One table, because a budget is one table: what it is, what it costs, which of five categories it belongs to, whether
-- it has been paid, and — once it has — who paid.
--
-- The rulings behind it, made rather than asked:
--
--   * SPLIT BETWEEN ORGANISERS, EQUALLY. The people who pay are the organisers. Per-guest arithmetic needs a headcount
--     on every line and a decision about who counts as a head, and it answers a question nobody asked at the point they
--     are writing the costs down. A fair share is total divided by organisers, and a cost records who actually paid.
--   * MONEY IS ORGANISERS-ONLY. It is not in the public projection and there is no switch to put it there. Money is the
--     thing people least want leaking through a link they sent to their mother.
--   * FIVE CATEGORIES, FIXED. Venue, food and drink, travel, extras, contingency. Renaming is possible; inventing a
--     sixth is not, because free-text categories make every total a guess.
--   * SETTLE-UP ONLY EXISTS ONCE SOMETHING IS PAID. Before that there is nothing to settle, and a list of zero-sum
--     transfers reads like a bug.

alter type public.capability add value if not exists 'manage_budget';
-- The activity log has a kind per surface; money gets its own, or every budget change is logged as a failure.
alter type public.activity_kind add value if not exists 'budget';

create table if not exists public.costs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category text not null default 'extras' check (category in ('venue', 'food', 'travel', 'extras', 'contingency')),
  amount_pence bigint not null check (amount_pence >= 0),
  status text not null default 'planned' check (status in ('planned', 'paid')),
  paid_by_member_id uuid references public.event_members (id) on delete set null,
  notes text not null default '',
  sort_order integer not null default 0,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Paid money has a payer; planned money does not. The database says so rather than trusting the form.
  constraint costs_payer_when_paid check (
    (status = 'paid' and paid_by_member_id is not null) or (status = 'planned')
  )
);

create index if not exists costs_event_idx on public.costs (event_id, category);

alter table public.costs enable row level security;

create policy "costs read members" on public.costs
  for select using (public.is_event_member(event_id));
create policy "costs write budget managers" on public.costs
  for insert with check (public.has_capability(event_id, 'manage_budget'));
create policy "costs update budget managers" on public.costs
  for update using (public.has_capability(event_id, 'manage_budget'))
  with check (public.has_capability(event_id, 'manage_budget'));
create policy "costs delete budget managers" on public.costs
  for delete using (public.has_capability(event_id, 'manage_budget'));

grant select, insert, update, delete on public.costs to authenticated;
revoke all on table public.costs from anon;

-- Plans that already exist have an Owner role that received every capability at the time it was created, and the new one
-- did not exist then. Give it to them, once, rather than making existing owners quietly unable to budget.
insert into public.role_capabilities (role_id, capability)
select r.id, 'manage_budget'::public.capability
  from public.roles r
 where r.is_owner
   and not exists (
     select 1 from public.role_capabilities rc where rc.role_id = r.id and rc.capability = 'manage_budget'
   );

-- And any organiser who was trusted with the work is trusted with what it costs.
insert into public.role_capabilities (role_id, capability)
select distinct r.id, 'manage_budget'::public.capability
  from public.roles r
  join public.role_capabilities existing on existing.role_id = r.id and existing.capability = 'manage_responsibilities'
 where not r.is_owner
   and not exists (
     select 1 from public.role_capabilities rc where rc.role_id = r.id and rc.capability = 'manage_budget'
   )
on conflict do nothing;
