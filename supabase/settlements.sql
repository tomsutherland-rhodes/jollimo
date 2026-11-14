-- SETTLING UP, FOR REAL.
--
-- The first version calculated what people owed and stopped there. That is half a feature: once Jon actually pays Elle
-- the £473.20, the app went on saying he owed it, forever, because nothing recorded that money had moved.
--
-- A settlement is a payment between two organisers: who paid whom, how much, and when. Balances are what somebody put in,
-- minus what they are on the hook for, plus what they have paid to other people, minus what they have received. Settle the
-- whole thing and every balance is zero — which is the only honest way to say "everyone is square".
--
-- Recorded, not transferred. Jollimo does not move money and never will; it keeps the ledger straight.

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  from_member_id uuid not null references public.event_members (id) on delete cascade,
  to_member_id uuid not null references public.event_members (id) on delete cascade,
  amount_pence bigint not null check (amount_pence > 0),
  note text not null default '',
  settled_at date not null default current_date,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint settlements_two_people check (from_member_id <> to_member_id)
);

create index if not exists settlements_event_idx on public.settlements (event_id, settled_at desc);

alter table public.settlements enable row level security;

create policy "settlements read members" on public.settlements
  for select using (public.is_event_member(event_id));
create policy "settlements write budget managers" on public.settlements
  for insert with check (public.has_capability(event_id, 'manage_budget'));
create policy "settlements delete budget managers" on public.settlements
  for delete using (public.has_capability(event_id, 'manage_budget'));

grant select, insert, update, delete on public.settlements to authenticated;
revoke all on table public.settlements from anon;
