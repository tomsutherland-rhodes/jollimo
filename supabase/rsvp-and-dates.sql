-- RSVP BY LINK, AND FINDING THE DATE.
--
-- Two loops this product exists for and could not do:
--
--   1. Somebody who is coming, not organising, opens one link and says whether they are coming. No account, no email
--      needed, no sign-up wall — the link is the credential, and it is a uuid so it cannot be guessed or enumerated.
--   2. Choosing the date. Every group event starts with "can you do the 14th?" in a group chat, and the chat does it
--      badly. A plan can now collect availability against two or four candidate dates, and the answers arrive in one
--      grid.
--
-- Both are functions rather than loosened row-level security: a visitor gets one JSON document, or one write to one
-- row, and no path to the tables themselves.

-- --------------------------------------------------------------------------
-- RSVP
-- --------------------------------------------------------------------------
alter table public.guests add column if not exists token uuid not null default gen_random_uuid();
create unique index if not exists guests_token_idx on public.guests (token);

/** The plan as the guest sees it: enough to say yes to, nothing more. */
create or replace function public.public_guest(p_token uuid)
returns jsonb
language sql security definer stable set search_path = public as $$
  select jsonb_build_object(
    'guest', jsonb_build_object(
      'name', g.name,
      'status', g.status,
      'partySize', g.party_size,
      'dietary', g.dietary
    ),
    'event', jsonb_build_object(
      'slug', e.slug,
      'title', e.title,
      'summary', e.summary,
      'location', e.location,
      'startDate', e.start_date,
      'endDate', coalesce(e.end_date, e.start_date),
      'startTime', e.start_time,
      'endTime', e.end_time,
      'allDay', e.all_day
    )
  )
  from public.guests g
  join public.events e on e.id = g.event_id
  where g.token = p_token
$$;

/** One write to one row. The token identifies the guest; nothing else can be touched. */
create or replace function public.guest_rsvp(
  p_token uuid,
  p_status text,
  p_party integer default null,
  p_dietary text default null
)
returns boolean
language plpgsql security definer set search_path = public as $$
declare updated integer;
begin
  if p_status not in ('confirmed', 'declined', 'maybe') then
    raise exception 'Choose coming, maybe or cannot make it.';
  end if;
  update public.guests
     set status = p_status::public.guest_status,
         party_size = greatest(1, least(50, coalesce(p_party, party_size))),
         dietary = coalesce(nullif(trim(p_dietary), ''), dietary),
         updated_at = now()
   where token = p_token;
  get diagnostics updated = row_count;
  return updated > 0;
end;
$$;

grant execute on function public.public_guest(uuid) to anon, authenticated;
grant execute on function public.guest_rsvp(uuid, text, integer, text) to anon, authenticated;

-- --------------------------------------------------------------------------
-- FINDING THE DATE
-- --------------------------------------------------------------------------
alter table public.events add column if not exists collecting_dates boolean not null default false;

create table if not exists public.date_options (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  starts_on date not null,
  ends_on date,
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists date_options_event_idx on public.date_options (event_id);

create table if not exists public.date_votes (
  id uuid primary key default gen_random_uuid(),
  option_id uuid not null references public.date_options (id) on delete cascade,
  voter uuid not null,
  name text not null,
  answer text not null check (answer in ('yes', 'maybe', 'no')),
  created_at timestamptz not null default now(),
  unique (option_id, voter)
);
create index if not exists date_votes_option_idx on public.date_votes (option_id);

alter table public.date_options enable row level security;
alter table public.date_votes enable row level security;

create policy "date options read members" on public.date_options
  for select using (public.is_event_member(event_id));
create policy "date options write managers" on public.date_options
  for insert with check (public.has_capability(event_id, 'manage_people'));
create policy "date options delete managers" on public.date_options
  for delete using (public.has_capability(event_id, 'manage_people'));

create policy "date votes read members" on public.date_votes
  for select using (exists (
    select 1 from public.date_options o where o.id = option_id and public.is_event_member(o.event_id)
  ));

grant select, insert, update, delete on public.date_options to authenticated;
grant select on public.date_votes to authenticated;

/**
 * The poll, as a link-holder sees it: candidate dates, how the answers are going, and what this voter said before.
 * Only answers while the plan is collecting dates — turning it off closes the poll without deleting the answers.
 */
create or replace function public.public_date_poll(p_slug text, p_voter uuid default null)
returns jsonb
language sql security definer stable set search_path = public as $$
  select case when e.collecting_dates then jsonb_build_object(
    'event', jsonb_build_object('slug', e.slug, 'title', e.title, 'location', e.location),
    'options', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'startsOn', o.starts_on,
        'endsOn', coalesce(o.ends_on, o.starts_on),
        'note', o.note,
        'yes', (select count(*) from public.date_votes v where v.option_id = o.id and v.answer = 'yes'),
        'maybe', (select count(*) from public.date_votes v where v.option_id = o.id and v.answer = 'maybe'),
        'no', (select count(*) from public.date_votes v where v.option_id = o.id and v.answer = 'no'),
        'mine', (select v.answer from public.date_votes v where v.option_id = o.id and v.voter = p_voter)
      ) order by o.starts_on)
      from public.date_options o where o.event_id = e.id
    ), '[]'::jsonb)
  ) else null end
  from public.events e where e.slug = lower(trim(p_slug))
$$;

/** One write, to one answer, on one option that belongs to a plan that is still collecting. */
create or replace function public.date_vote(
  p_slug text,
  p_option uuid,
  p_voter uuid,
  p_name text,
  p_answer text
)
returns boolean
language plpgsql security definer set search_path = public as $$
declare target uuid;
begin
  if p_answer not in ('yes', 'maybe', 'no') then raise exception 'Answer yes, maybe or no.'; end if;
  if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'Add your name so the organiser knows who answered.'; end if;

  select o.id into target
    from public.date_options o
    join public.events e on e.id = o.event_id
   where o.id = p_option and e.slug = lower(trim(p_slug)) and e.collecting_dates;

  if target is null then return false; end if;

  insert into public.date_votes (option_id, voter, name, answer)
  values (target, p_voter, left(trim(p_name), 80), p_answer)
  on conflict (option_id, voter) do update
    set answer = excluded.answer, name = excluded.name;

  return true;
end;
$$;

grant execute on function public.public_date_poll(text, uuid) to anon, authenticated;
grant execute on function public.date_vote(text, uuid, uuid, text, text) to anon, authenticated;
