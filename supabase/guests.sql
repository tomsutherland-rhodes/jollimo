-- A GUEST LIST, WHICH IS NOT AN ORGANISER LIST.
--
-- The only people model was "organisers", capped at ten. So a dinner for thirty, a fair for forty and a meetup for
-- twenty had nowhere to record the people the event is actually for: who is coming, how many of them, what they
-- cannot eat. "Guest list" existed as a role name and nothing else.
--
-- A guest is not a user. They never sign in, they have no profile, no capabilities and no access — they are a line
-- in a list that the organisers keep. That is why this is a separate table rather than a flag on event_members:
-- conflating the two is how you end up with a ten-person cap on a wedding.

create type public.guest_status as enum ('invited', 'confirmed', 'declined', 'maybe');

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  email text,
  status public.guest_status not null default 'invited',
  /** How many heads this line represents: a family of four is one line, four people. */
  party_size integer not null default 1 check (party_size between 1 and 50),
  dietary text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index guests_event_idx on public.guests (event_id);

create trigger guests_touch before update on public.guests
for each row execute function public.touch_updated_at();

alter table public.guests enable row level security;

/** Any organiser on the plan can see the list — it is the plan's business, not a private address book. */
create policy "guests read members" on public.guests
  for select using (public.is_event_member(event_id));

create policy "guests write managers" on public.guests
  for insert with check (public.has_capability(event_id, 'manage_people'));

create policy "guests update managers" on public.guests
  for update using (public.has_capability(event_id, 'manage_people'))
  with check (public.has_capability(event_id, 'manage_people'));

create policy "guests delete managers" on public.guests
  for delete using (public.has_capability(event_id, 'manage_people'));

grant select, insert, update, delete on public.guests to authenticated;
