-- Jollimo production baseline
-- Apply in a new Supabase project in ap-southeast-1 (Singapore).
-- The local app uses localStorage; this schema is the production target.

create extension if not exists pgcrypto;

create type public.date_mode as enum ('single', 'range');
create type public.event_status as enum ('active', 'archived');
create type public.member_status as enum ('invited', 'active', 'declined', 'removed');
create type public.responsibility_status as enum ('open', 'doing', 'done', 'blocked');
create type public.capability as enum (
  'view_event', 'edit_event', 'manage_people', 'manage_roles',
  'manage_responsibilities', 'update_own', 'comment', 'export_event', 'delete_event'
);
create type public.activity_kind as enum ('event', 'people', 'role', 'responsibility');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  email text not null,
  initials text not null default '??' check (char_length(initials) between 1 and 3),
  color text not null default '#E4EAD8',
  ink text not null default '#3B4727',
  timezone text not null default 'Europe/London',
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(title) between 1 and 80),
  summary text not null default '' check (char_length(summary) <= 180),
  location text not null default '' check (char_length(location) <= 120),
  date_mode public.date_mode not null default 'single',
  start_date date not null,
  end_date date,
  start_time time,
  end_time time,
  all_day boolean not null default true,
  timezone text not null default 'Europe/London',
  accent text not null default '#4F5F32',
  status public.event_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_date_shape check (
    (date_mode = 'single' and end_date is null)
    or (date_mode = 'range' and end_date is not null and end_date >= start_date)
  ),
  constraint events_time_shape check (all_day or (start_time is not null and end_time is not null))
);
create index events_owner_idx on public.events(owner_id);
create index events_dates_idx on public.events(start_date, end_date);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  description text not null default '' check (char_length(description) <= 160),
  color text not null default '#4F5F32',
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);
create index roles_event_idx on public.roles(event_id);
create unique index roles_one_owner_idx on public.roles(event_id) where is_owner;

create table public.role_capabilities (
  role_id uuid not null references public.roles(id) on delete cascade,
  capability public.capability not null,
  primary key (role_id, capability)
);

create table public.event_members (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  primary_role_id uuid not null references public.roles(id) on delete restrict,
  status public.member_status not null default 'active',
  joined_at timestamptz not null default now(),
  unique (event_id, profile_id)
);
create index event_members_profile_idx on public.event_members(profile_id);

create table public.member_roles (
  member_id uuid not null references public.event_members(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  primary key (member_id, role_id)
);

create table public.responsibilities (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  notes text not null default '' check (char_length(notes) <= 2000),
  assignee_member_id uuid not null references public.event_members(id) on delete restrict,
  due_date date,
  status public.responsibility_status not null default 'open',
  sort_order integer not null default 0,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index responsibilities_event_idx on public.responsibilities(event_id, status);
create index responsibilities_assignee_idx on public.responsibilities(assignee_member_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  email text not null,
  role_id uuid not null references public.roles(id) on delete restrict,
  token_hash text not null unique,
  invited_by uuid not null references public.profiles(id) on delete restrict,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index invitations_event_idx on public.invitations(event_id, created_at desc);
create index invitations_email_idx on public.invitations(lower(email));

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  message text not null check (char_length(message) <= 280),
  kind public.activity_kind not null default 'event',
  created_at timestamptz not null default now()
);
create index activities_event_idx on public.activities(event_id, created_at desc);

create table public.billing_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  plan text not null default 'free',
  status text not null default 'inactive',
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.stripe_events (
  id text primary key,
  type text not null,
  payload jsonb not null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

-- --------------------------------------------------------------------------
-- Helpers
-- --------------------------------------------------------------------------
create or replace function public.is_event_member(p_event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.events e where e.id = p_event and e.owner_id = auth.uid()
  ) or exists (
    select 1 from public.event_members m
    where m.event_id = p_event and m.profile_id = auth.uid() and m.status = 'active'
  );
$$;

create or replace function public.is_event_owner(p_event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events where id = p_event and owner_id = auth.uid());
$$;

create or replace function public.has_capability(p_event uuid, p_capability public.capability)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_event_owner(p_event) or exists (
    select 1
    from public.event_members m
    join public.member_roles mr on mr.member_id = m.id
    join public.role_capabilities rc on rc.role_id = mr.role_id
    where m.event_id = p_event
      and m.profile_id = auth.uid()
      and m.status = 'active'
      and rc.capability = p_capability
  );
$$;

create or replace function public.is_event_colleague(p_profile uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_profile = auth.uid() or exists (
    select 1
    from public.event_members mine
    join public.event_members theirs on theirs.event_id = mine.event_id
    where mine.profile_id = auth.uid() and mine.status = 'active'
      and theirs.profile_id = p_profile and theirs.status = 'active'
  );
$$;

-- --------------------------------------------------------------------------
-- Guardrails
-- --------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger events_touch before update on public.events for each row execute function public.touch_updated_at();
create trigger responsibilities_touch before update on public.responsibilities for each row execute function public.touch_updated_at();
create trigger billing_accounts_touch before update on public.billing_accounts for each row execute function public.touch_updated_at();

create or replace function public.enforce_member_limit()
returns trigger language plpgsql as $$
declare member_count integer;
begin
  select count(*) into member_count from public.event_members where event_id = new.event_id;
  if member_count >= 10 then
    raise exception 'An event can have at most 10 organisers, including the owner.';
  end if;
  return new;
end;
$$;
create trigger event_members_limit before insert on public.event_members
for each row execute function public.enforce_member_limit();

create or replace function public.protect_owner_membership()
returns trigger language plpgsql as $$
begin
  if exists (select 1 from public.events where id = old.event_id and owner_id = old.profile_id) then
    raise exception 'Transfer ownership before removing the owner.';
  end if;
  return old;
end;
$$;
create trigger event_members_protect_owner before delete on public.event_members
for each row execute function public.protect_owner_membership();

create or replace function public.protect_owner_role()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and old.is_owner then
    raise exception 'The Owner role cannot be deleted.';
  end if;
  if tg_op = 'UPDATE' and old.is_owner and not new.is_owner then
    raise exception 'The Owner role cannot be demoted.';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger roles_protect_owner before update or delete on public.roles
for each row execute function public.protect_owner_role();

-- --------------------------------------------------------------------------
-- Profile creation from Supabase Auth
-- --------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare display_name text;
begin
  display_name := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1), 'Organiser');
  insert into public.profiles (id, name, email, initials, timezone)
  values (
    new.id,
    left(display_name, 80),
    coalesce(new.email, ''),
    upper(left(regexp_replace(display_name, '[^A-Za-z ]', '', 'g'), 2)),
    'Europe/London'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();


-- Bootstrap the owner role, default roles and owner membership for a new event.
create or replace function public.bootstrap_event()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner_role uuid;
  co_role uuid;
  contributor_role uuid;
  viewer_role uuid;
  owner_member uuid;
begin
  insert into public.roles (event_id, name, description, color, is_owner)
  values (new.id, 'Owner', 'Accountable for the event, access and billing.', '#3B4727', true)
  returning id into owner_role;

  insert into public.role_capabilities (role_id, capability)
  select owner_role, unnest(enum_range(null::public.capability));

  insert into public.roles (event_id, name, description, color)
  values (new.id, 'Co-organiser', 'A trusted partner who can run the plan day to day.', '#4F5F32')
  returning id into co_role;
  insert into public.role_capabilities (role_id, capability)
  values (co_role, 'view_event'), (co_role, 'edit_event'), (co_role, 'manage_people'),
         (co_role, 'manage_responsibilities'), (co_role, 'comment'), (co_role, 'export_event');

  insert into public.roles (event_id, name, description, color)
  values (new.id, 'Contributor', 'Someone with a lane. They act on their own work.', '#7D8F5B')
  returning id into contributor_role;
  insert into public.role_capabilities (role_id, capability)
  values (contributor_role, 'view_event'), (contributor_role, 'update_own'), (contributor_role, 'comment');

  insert into public.roles (event_id, name, description, color)
  values (new.id, 'Viewer', 'A trusted observer who needs the plan but not edit rights.', '#C08A3E')
  returning id into viewer_role;
  insert into public.role_capabilities (role_id, capability)
  values (viewer_role, 'view_event');

  insert into public.event_members (event_id, profile_id, primary_role_id, status)
  values (new.id, new.owner_id, owner_role, 'active')
  returning id into owner_member;

  insert into public.member_roles (member_id, role_id) values (owner_member, owner_role);
  return new;
end;
$$;
create trigger events_bootstrap after insert on public.events
for each row execute function public.bootstrap_event();

create or replace function public.transfer_event_ownership(p_event uuid, p_member uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
  v_target uuid;
  v_owner_role uuid;
  v_co_role uuid;
  v_old_member uuid;
begin
  select owner_id into v_owner from public.events where id = p_event for update;
  if v_owner is null then raise exception 'Event not found.'; end if;
  if v_owner <> auth.uid() then raise exception 'Only the current owner can transfer ownership.'; end if;

  select profile_id into v_target from public.event_members
  where id = p_member and event_id = p_event and status = 'active';
  if v_target is null then raise exception 'That organiser is not active on this event.'; end if;
  if v_target = v_owner then raise exception 'They are already the owner.'; end if;

  select id into v_owner_role from public.roles where event_id = p_event and is_owner = true;
  if v_owner_role is null then raise exception 'The event has no Owner role.'; end if;

  select id into v_co_role from public.roles
  where event_id = p_event and not is_owner and name = 'Co-organiser' limit 1;
  if v_co_role is null then
    insert into public.roles (event_id, name, description, color)
    values (p_event, 'Co-organiser', 'A trusted partner who can run the plan day to day.', '#4F5F32')
    returning id into v_co_role;
    insert into public.role_capabilities (role_id, capability)
    values (v_co_role, 'view_event'), (v_co_role, 'edit_event'), (v_co_role, 'manage_people'),
           (v_co_role, 'manage_responsibilities'), (v_co_role, 'comment'), (v_co_role, 'export_event');
  end if;

  select id into v_old_member from public.event_members
  where event_id = p_event and profile_id = v_owner;

  update public.events set owner_id = v_target where id = p_event;
  delete from public.member_roles
  using public.event_members m
  where m.id = member_roles.member_id and m.event_id = p_event and member_roles.role_id = v_owner_role;

  insert into public.member_roles (member_id, role_id) values (p_member, v_owner_role)
  on conflict do nothing;
  update public.event_members set primary_role_id = v_owner_role where id = p_member;

  if v_old_member is not null then
    if not exists (select 1 from public.member_roles where member_id = v_old_member) then
      insert into public.member_roles (member_id, role_id) values (v_old_member, v_co_role)
      on conflict do nothing;
      update public.event_members set primary_role_id = v_co_role where id = v_old_member;
    end if;
  end if;
end;
$$;

-- --------------------------------------------------------------------------
-- RLS
-- --------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.roles enable row level security;
alter table public.role_capabilities enable row level security;
alter table public.event_members enable row level security;
alter table public.member_roles enable row level security;
alter table public.responsibilities enable row level security;
alter table public.invitations enable row level security;
alter table public.activities enable row level security;
alter table public.billing_accounts enable row level security;
alter table public.stripe_events enable row level security;

create policy "profiles read colleagues" on public.profiles for select
using (public.is_event_colleague(id));
create policy "profiles update self" on public.profiles for update
using (id = auth.uid()) with check (id = auth.uid());

-- Reading is ownership OR membership, and ownership is not redundant. PostgreSQL applies the SELECT policy to
-- rows returned by INSERT ... RETURNING, and a row inserted by the statement still executing is not visible to
-- the lookup inside is_event_member. With membership alone, an insert that returns the new row — PostgREST's
-- return=representation, which the app uses to learn the id it just created — was refused by RLS for the row's
-- own owner, reported as "new row violates row-level security policy for table events".
create policy "events read members" on public.events for select
using (owner_id = auth.uid() or public.is_event_member(id));
create policy "events insert own" on public.events for insert
with check (owner_id = auth.uid());
create policy "events update editors" on public.events for update
using (public.has_capability(id, 'edit_event'))
with check (public.has_capability(id, 'edit_event'));
create policy "events delete owner" on public.events for delete
using (public.is_event_owner(id));

create policy "roles read members" on public.roles for select
using (public.is_event_member(event_id));
create policy "roles insert managers" on public.roles for insert
with check (public.has_capability(event_id, 'manage_roles'));
create policy "roles update managers" on public.roles for update
using (public.has_capability(event_id, 'manage_roles'))
with check (public.has_capability(event_id, 'manage_roles'));
create policy "roles delete managers" on public.roles for delete
using (public.has_capability(event_id, 'manage_roles') and not is_owner);

create policy "capabilities read members" on public.role_capabilities for select
using (exists (select 1 from public.roles r where r.id = role_id and public.is_event_member(r.event_id)));
create policy "capabilities write managers" on public.role_capabilities for all
using (exists (
  select 1 from public.roles r
  where r.id = role_id and not r.is_owner and public.has_capability(r.event_id, 'manage_roles')
))
with check (exists (
  select 1 from public.roles r
  where r.id = role_id and not r.is_owner and public.has_capability(r.event_id, 'manage_roles')
));

create policy "members read members" on public.event_members for select
using (public.is_event_member(event_id));
create policy "members insert managers" on public.event_members for insert
with check (public.has_capability(event_id, 'manage_people'));
create policy "members update managers" on public.event_members for update
using (public.has_capability(event_id, 'manage_people'))
with check (public.has_capability(event_id, 'manage_people'));
create policy "members delete managers" on public.event_members for delete
using (public.has_capability(event_id, 'manage_people'));

create policy "member_roles read members" on public.member_roles for select
using (exists (select 1 from public.event_members m where m.id = member_id and public.is_event_member(m.event_id)));
create policy "member_roles write managers" on public.member_roles for all
using (exists (select 1 from public.event_members m where m.id = member_id and public.has_capability(m.event_id, 'manage_people')))
with check (exists (select 1 from public.event_members m where m.id = member_id and public.has_capability(m.event_id, 'manage_people')));

create policy "responsibilities read members" on public.responsibilities for select
using (public.is_event_member(event_id));
create policy "responsibilities insert managers" on public.responsibilities for insert
with check (public.has_capability(event_id, 'manage_responsibilities'));
create policy "responsibilities update managers or own" on public.responsibilities for update
using (
  public.has_capability(event_id, 'manage_responsibilities')
  or exists (
    select 1 from public.event_members m
    where m.id = assignee_member_id and m.profile_id = auth.uid() and m.status = 'active'
  ) and public.has_capability(event_id, 'update_own')
)
with check (
  public.has_capability(event_id, 'manage_responsibilities')
  or exists (
    select 1 from public.event_members m
    where m.id = assignee_member_id and m.profile_id = auth.uid() and m.status = 'active'
  ) and public.has_capability(event_id, 'update_own')
);
create policy "responsibilities delete managers" on public.responsibilities for delete
using (public.has_capability(event_id, 'manage_responsibilities'));

create policy "invitations manage people" on public.invitations for all
using (public.has_capability(event_id, 'manage_people'))
with check (public.has_capability(event_id, 'manage_people'));

create policy "activities read members" on public.activities for select
using (public.is_event_member(event_id));
create policy "activities insert members" on public.activities for insert
with check (public.is_event_member(event_id) and actor_id = auth.uid());

create policy "billing read own" on public.billing_accounts for select
using (owner_id = auth.uid());

-- stripe_events intentionally has no client policy. Webhooks use the service role.


-- Realtime: enable the tables the app subscribes to. Supabase respects RLS on
-- these streams.
do $$
begin
  alter publication supabase_realtime add table
    public.events,
    public.roles,
    public.role_capabilities,
    public.event_members,
    public.member_roles,
    public.responsibilities,
    public.activities;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- --------------------------------------------------------------------------
-- Privileges
--
-- RLS decides WHICH ROWS a caller may see. It does not decide whether the caller may touch the table at all:
-- that is a GRANT, and without one PostgREST answers every request for these tables with 401 - the tables
-- exist, the key is valid, and nothing works.
--
-- Supabase only grants these automatically when the project has "Automatically expose new tables" turned on.
-- Newer projects ship with it OFF (the dashboard recommends off, because it hands privileges to every new
-- table by default), so the baseline must say it explicitly: that setting being off is not a reason to have
-- no API at all, it is a reason to be deliberate about it.
--
-- These grants are not the security boundary. They are broad on purpose - anon may address the tables - and
-- every one of them is row-filtered by the policies above. A caller with no session sees nothing, because
-- auth.uid() is null and no policy admits an anonymous row.
-- --------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;

-- And for whatever is created later, so a new table is not silently unreachable.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on routines to anon, authenticated, service_role;

-- --------------------------------------------------------------------------
-- Tasks (added with Revision D; the delta for an existing project is supabase/tasks.sql)
-- --------------------------------------------------------------------------
-- TASKS: TIME SPENT.
--
-- A responsibility is work owed: no time, a status, an owner. A task is time spent: a start, an end, an owner.
-- They are separate objects because a responsibility that takes ten minutes and one that eats a Saturday have
-- the same shape, while tasks cannot exist without times. They are connected because a responsibility can flow
-- into a task ("put it in a day"), and this table is that connection.
--
-- Two things the columns cannot enforce on their own, so a trigger does:
--   * a task and its responsibility must belong to the same event
--   * a task's owner must be an ACTIVE organiser of that event, so reassigning to somebody who has left fails
--     loudly instead of orphaning the work
--
-- There is no such thing as an unowned task. owner_member_id is NOT NULL: a task with nobody on it is a task
-- nobody does. The composer defaults it to the plan owner and lets the person go elsewhere.

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  responsibility_id uuid references public.responsibilities(id) on delete set null,
  owner_member_id uuid not null references public.event_members(id) on delete restrict,
  title text not null check (char_length(title) between 1 and 120),
  notes text not null default '' check (char_length(notes) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  kind text not null default 'plan',
  status text not null default 'planned' check (status in ('planned', 'doing', 'done', 'skipped')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_time_order check (ends_at > starts_at)
);

create index tasks_event_time_idx on public.tasks (event_id, starts_at);
create index tasks_owner_idx on public.tasks (owner_member_id);

create trigger tasks_touch before update on public.tasks
for each row execute function public.touch_updated_at();

create or replace function public.tasks_check_links()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.responsibility_id is not null and not exists (
    select 1 from public.responsibilities r
     where r.id = new.responsibility_id and r.event_id = new.event_id
  ) then
    raise exception 'That responsibility belongs to another event.';
  end if;

  if not exists (
    select 1 from public.event_members m
     where m.id = new.owner_member_id
       and m.event_id = new.event_id
       and m.status = 'active'
  ) then
    raise exception 'A task needs an active organiser from this event.';
  end if;

  return new;
end;
$$;

create trigger tasks_links before insert or update on public.tasks
for each row execute function public.tasks_check_links();

alter table public.tasks enable row level security;

-- Reading: anybody on the plan.
-- Writing: somebody who manages the work, or the person the task is for, acting on their own.
create policy "tasks read members" on public.tasks for select
using (public.is_event_member(event_id));

create policy "tasks insert managers or own" on public.tasks for insert
with check (
  public.has_capability(event_id, 'manage_responsibilities')
  or (
    public.has_capability(event_id, 'update_own')
    and exists (
      select 1 from public.event_members m
       where m.id = owner_member_id and m.profile_id = auth.uid() and m.status = 'active'
    )
  )
);

create policy "tasks update managers or own" on public.tasks for update
using (
  public.has_capability(event_id, 'manage_responsibilities')
  or (
    public.has_capability(event_id, 'update_own')
    and exists (
      select 1 from public.event_members m
       where m.id = owner_member_id and m.profile_id = auth.uid() and m.status = 'active'
    )
  )
)
with check (
  public.has_capability(event_id, 'manage_responsibilities')
  or (
    public.has_capability(event_id, 'update_own')
    and exists (
      select 1 from public.event_members m
       where m.id = owner_member_id and m.profile_id = auth.uid() and m.status = 'active'
    )
  )
);

create policy "tasks delete managers" on public.tasks for delete
using (public.has_capability(event_id, 'manage_responsibilities'));

-- The grants are explicit for the same reason as the baseline: Supabase only grants automatically when
-- "Automatically expose new tables" is on, and newer projects ship with it off.
grant select, insert, update, delete on public.tasks to anon, authenticated, service_role;

-- Realtime, so two people looking at the same day see the same day.
do $$
begin
  alter publication supabase_realtime add table public.tasks;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- --------------------------------------------------------------------------
-- Readable addresses (delta for an existing project: supabase/slugs.sql)
-- --------------------------------------------------------------------------
-- A READABLE ADDRESS FOR EVERY PLAN.
--
-- Events were addressed by uuid: /e/29124c4e-0591-40e9-940e-7aa6b248bf29. That is fine for a machine and
-- useless for a person pasting an address into a group chat.
--
-- Three rules make a slug a feature rather than a liability:
--
--   1. It is assigned once, from the title, and never moves by itself. Renaming a plan must not silently break
--      a link somebody sent yesterday.
--   2. Collisions get a suffix (-2, -3) rather than an error: two plans called Christmas is an ordinary fact.
--   3. The uuid keeps working. Every link already in an inbox resolves, forever, because the app looks up an id
--      first and only then a slug.
--
-- Uniqueness is global rather than per-account: these addresses are pasted between people, so the address is
-- the address.

alter table public.events add column if not exists slug text;

/** "Mum's 70th!" -> "mum-s-70th" -> "mum-s-70th". Accents dropped, everything else collapsed to hyphens. */
create or replace function public.slugify(value text)
returns text language sql immutable as $$
  select trim(both '-' from
    regexp_replace(
      regexp_replace(
        lower(translate(coalesce(value, ''), 'áàâäãåéèêëíìîïóòôöõúùûüñç', 'aaaaaaeeeeiiiiooooouuuunc')),
        '[^a-z0-9]+', '-', 'g'),
      '-+', '-', 'g')
  )
$$;

/**
 * Give an event the first free slug derived from its title. Called on insert, and used to backfill.
 * Returns the slug it settled on.
 */
create or replace function public.assign_event_slug(p_event uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  base text;
  candidate text;
  suffix integer := 1;
begin
  select public.slugify(title) into base from public.events where id = p_event;
  if base is null or base = '' then
    base := 'plan';
  end if;
  base := left(base, 60);
  candidate := base;

  while exists (select 1 from public.events where slug = candidate and id <> p_event) loop
    suffix := suffix + 1;
    candidate := left(base, 55) || '-' || suffix;
  end loop;

  update public.events set slug = candidate where id = p_event;
  return candidate;
end;
$$;

-- New events name themselves.
create or replace function public.events_assign_slug()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.slug is null or new.slug = '' then
    perform public.assign_event_slug(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists events_name_itself on public.events;
create trigger events_name_itself after insert on public.events
for each row execute function public.events_assign_slug();

-- Existing events catch up.
do $$
declare row_record record;
begin
  for row_record in select id from public.events where slug is null or slug = '' loop
    perform public.assign_event_slug(row_record.id);
  end loop;
end $$;

create unique index if not exists events_slug_idx on public.events (slug) where slug is not null;

-- Nobody may set a slug that is not a slug.
alter table public.events drop constraint if exists events_slug_shape;
alter table public.events add constraint events_slug_shape
  check (slug is null or (slug = public.slugify(slug) and char_length(slug) between 1 and 60));

-- --------------------------------------------------------------------------
-- Deleting a plan must be possible (delta for an existing project: supabase/delete-event.sql)
-- --------------------------------------------------------------------------
-- LETTING A PLAN BE DELETED.
--
-- Deleting an event cascades: its roles, its members, its responsibilities all go with it. Two triggers exist to
-- protect the owner — "the Owner role cannot be deleted" and "transfer ownership before removing the owner" — and
-- both fired on that cascade, because a cascading delete looks exactly like somebody deleting those rows.
--
-- The result: no event could ever be deleted, by anybody, from anywhere. The database refused, and the app showed
-- the refusal as though it were a rule about roles.
--
-- The triggers now distinguish the two situations. A cascading delete runs inside the foreign key's own trigger,
-- which is one level of nesting deeper than a direct delete; pg_trigger_depth() is the honest way to see that.
-- The second read — "is the event still here?" — is the same fact stated a different way, and covers a cascade
-- that arrives by some other route.
--
-- Everything else about the protection is unchanged: a direct delete of the Owner role is still refused, an
-- owner cannot be demoted, and the owner's membership cannot be removed without a transfer.

create or replace function public.protect_owner_role()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    -- The plan is going away: this is not somebody removing the Owner role.
    if pg_trigger_depth() > 1 then return old; end if;
    if not exists (select 1 from public.events where id = old.event_id) then return old; end if;
    if old.is_owner then
      raise exception 'The Owner role cannot be deleted.';
    end if;
    return old;
  end if;

  if old.is_owner and not new.is_owner then
    raise exception 'The Owner role cannot be demoted.';
  end if;
  return coalesce(new, old);
end;
$$;

create or replace function public.protect_owner_membership()
returns trigger language plpgsql as $$
begin
  -- Same distinction: the plan is going away, so its owner's membership is not being removed by a person.
  if pg_trigger_depth() > 1 then return old; end if;
  if not exists (select 1 from public.events where id = old.event_id) then return old; end if;

  if exists (select 1 from public.events where id = old.event_id and owner_id = old.profile_id) then
    raise exception 'Transfer ownership before removing the owner.';
  end if;
  return old;
end;
$$;

-- --------------------------------------------------------------------------
-- Public read-only links (delta: supabase/public-plan.sql)
-- --------------------------------------------------------------------------
-- A PLAN ANYBODY CAN LOOK AT, WITHOUT AN ACCOUNT.
--
-- "Plan together" is the product, and until now a shared link died at a login wall: the person you sent it to had
-- to create an account, and the page they were trying to see was forgotten on the way in. That breaks the loop at
-- the exact moment it should pay off.
--
-- A plan can now be marked public. `/p/<slug>` then shows a read-only view to anybody holding the link: what the
-- plan is, when it is, who is in it and what they are doing. No account, no editing, nothing private.
--
-- Deliberately NOT exposed, whatever is marked public:
--   * email addresses — a plan is shared with cousins, not with their inboxes
--   * ids of any kind — they are a route back into the private surface
--   * the activity log — who said what to whom stays inside the plan
--   * anything at all when public_read is false, including the fact that the plan exists
--
-- The projection happens inside a SECURITY DEFINER function rather than by loosening row-level security, so a
-- public visitor has no path to the tables themselves. The function returns one JSON document and nothing else.

alter table public.events add column if not exists public_read boolean not null default false;

create or replace function public.public_plan(p_slug text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select case when e.public_read then jsonb_build_object(
    'event', jsonb_build_object(
      'slug', e.slug,
      'title', e.title,
      'summary', e.summary,
      'location', e.location,
      'dateMode', e.date_mode,
      'startDate', e.start_date,
      'endDate', coalesce(e.end_date, e.start_date),
      'startTime', e.start_time,
      'endTime', e.end_time,
      'allDay', e.all_day,
      'timezone', e.timezone,
      'accent', e.accent
    ),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', p.name,
        'initials', p.initials,
        'isOwner', e.owner_id = p.id,
        'roles', coalesce((
          select jsonb_agg(r.name order by r.is_owner desc, r.name)
            from public.member_roles mr join public.roles r on r.id = mr.role_id
           where mr.member_id = m.id
        ), '[]'::jsonb)
      ) order by (e.owner_id = p.id) desc, p.name)
        from public.event_members m
        join public.profiles p on p.id = m.profile_id
       where m.event_id = e.id and m.status = 'active'
    ), '[]'::jsonb),
    'duties', coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', d.title,
        'status', d.status,
        'dueDate', d.due_date,
        'owner', owner_profile.name
      ) order by d.due_date nulls last, d.sort_order)
        from public.responsibilities d
        join public.event_members om on om.id = d.assignee_member_id
        join public.profiles owner_profile on owner_profile.id = om.profile_id
       where d.event_id = e.id
    ), '[]'::jsonb),
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', t.title,
        'startsAt', t.starts_at,
        'endsAt', t.ends_at,
        'kind', t.kind,
        'owner', task_owner.name
      ) order by t.starts_at)
        from public.tasks t
        join public.event_members tm on tm.id = t.owner_member_id
        join public.profiles task_owner on task_owner.id = tm.profile_id
       where t.event_id = e.id
    ), '[]'::jsonb)
  ) else null end
  from public.events e
  where e.slug = lower(trim(p_slug))
$$;

grant execute on function public.public_plan(text) to anon, authenticated;

-- --------------------------------------------------------------------------
-- Guests (delta: supabase/guests.sql)
-- --------------------------------------------------------------------------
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

-- --------------------------------------------------------------------------
-- Names from emails, done properly (delta: supabase/names.sql)
-- --------------------------------------------------------------------------
-- NAMES THAT LOOK LIKE NAMES.
--
-- Profiles were created straight from the email address: tom.sutherland.rhodes, leesagec, joe.eval.mw4wd1vw. Those
-- strings then appear everywhere a person does — the organiser stack, the activity log, the responsibility rows, and
-- on the read-only page somebody sends to their family. It reads like a database leak, and it is the first thing a
-- stranger sees of the people in a plan.
--
-- Two functions and a backfill. The trigger now prefers a name supplied at sign-up, falls back to something derived
-- from the address, and never leaves the initials empty or made of punctuation.

create or replace function public.name_from_email(address text)
returns text language sql immutable as $$
  select coalesce(
    nullif(
      initcap(
        trim(both ' ' from
          regexp_replace(
            regexp_replace(split_part(coalesce(address, ''), '@', 1), '[0-9]{4,}', '', 'g'),
            '[._+\-]+', ' ', 'g'
          )
        )
      ),
      ''
    ),
    'Organiser'
  )
$$;

create or replace function public.initials_from_name(full_name text)
returns text language sql immutable as $$
  select coalesce(
    nullif(
      upper(
        left(
          (select string_agg(left(word, 1), '' order by position)
             from (select word, position
                     from regexp_split_to_table(coalesce(full_name, ''), '\s+') with ordinality as t(word, position)
                    where word <> ''
                    limit 2) words),
          2
        )
      ),
      ''
    ),
    '??'
  )
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare display_name text;
begin
  display_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    public.name_from_email(new.email)
  );
  insert into public.profiles (id, name, email, initials, timezone)
  values (
    new.id,
    left(display_name, 80),
    coalesce(new.email, ''),
    public.initials_from_name(display_name),
    'Europe/London'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Existing profiles catch up: only those that still look like an email local part, so a chosen name is never
-- overwritten by a guess.
update public.profiles
   set name = public.name_from_email(email),
       initials = public.initials_from_name(public.name_from_email(email))
 where name = split_part(email, '@', 1)
    or name ~ '^[a-z0-9._+-]+$';

-- --------------------------------------------------------------------------
-- Relative deadlines (delta: supabase/relative-due.sql)
-- --------------------------------------------------------------------------
-- RELATIVE DEADLINES.
--
-- A job's date was always absolute, so moving the plan broke the plan: "book the restaurant by 12 November" stayed
-- on 12 November when the trip moved to December. Most planning failures are that exact mistake.
--
-- A job can now be due "2 weeks before the day". The offset is stored; the date is derived. Nothing has to be
-- rewritten when the plan's dates change, and nothing can get out of step, because there is only one place the
-- answer comes from.
--
-- due_offset_days is negative for "before the day" (-14 = two weeks before), 0 for the day itself, positive for
-- after (a thank-you note is +2). When it is set, due_date is ignored.

alter table public.responsibilities add column if not exists due_offset_days integer;

-- --------------------------------------------------------------------------
-- RSVP by link, and finding the date (delta: supabase/rsvp-and-dates.sql)
-- --------------------------------------------------------------------------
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

-- --------------------------------------------------------------------------
-- Invite by link (delta: supabase/invite-links.sql)
-- --------------------------------------------------------------------------
-- INVITE BY LINK.
--
-- Invitations went by email, so adding a second person depended on a mail provider that is not working. A link does not.
-- The organiser copies it, sends it however they already talk to that person, and the person lands on a page that says
-- what they are being asked to help with.
--
-- What the link is NOT: a way to join without an account. An organiser is a person with a profile, capabilities and a
-- place in the activity log — that requires an identity. The link removes the email, not the sign-in; the person can
-- create an account with a password in ten seconds and the invitation is waiting for them on the other side.
--
-- The token is a uuid, the role is fixed at creation, and revocation is immediate: a revoked link answers exactly like
-- an unknown one, so nothing leaks about plans somebody was removed from.

create table if not exists public.invite_links (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  role_id uuid not null references public.roles (id) on delete cascade,
  token uuid not null default gen_random_uuid() unique,
  created_by uuid references public.profiles (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists invite_links_event_idx on public.invite_links (event_id);

alter table public.invite_links enable row level security;

create policy "invite links read members" on public.invite_links
  for select using (public.is_event_member(event_id));
create policy "invite links write managers" on public.invite_links
  for insert with check (public.has_capability(event_id, 'manage_people'));
create policy "invite links revoke managers" on public.invite_links
  for update using (public.has_capability(event_id, 'manage_people'))
  with check (public.has_capability(event_id, 'manage_people'));
create policy "invite links delete managers" on public.invite_links
  for delete using (public.has_capability(event_id, 'manage_people'));

grant select, insert, update, delete on public.invite_links to authenticated;

/**
 * What a link-holder is being asked to join: the plan, the role, and whether the link is still good. Says nothing
 * about who else is on the plan — an expired link and a revoked one are indistinguishable.
 */
create or replace function public.public_invite_link(p_token uuid)
returns jsonb
language sql security definer stable set search_path = public as $$
  select case
    when l.id is null then null
    else jsonb_build_object(
      'event', jsonb_build_object(
        'slug', e.slug,
        'title', e.title,
        'summary', e.summary,
        'startDate', e.start_date,
        'endDate', coalesce(e.end_date, e.start_date),
        'location', e.location
      ),
      'role', jsonb_build_object('name', r.name, 'description', r.description)
    )
  end
  from public.invite_links l
  join public.events e on e.id = l.event_id
  join public.roles r on r.id = l.role_id
  where l.token = p_token and l.revoked_at is null
$$;

/**
 * Join the plan. Called by a signed-in person holding the link; refuses politely when the link is dead, when they are
 * already on the plan, or when the ten-organiser limit has been reached.
 */
create or replace function public.accept_invite_link(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  link public.invite_links;
  me uuid := auth.uid();
  member_id uuid;
  member_count integer;
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'Sign in first, then open this link again.');
  end if;

  select * into link from public.invite_links
   where token = p_token and revoked_at is null;
  if link.id is null then
    return jsonb_build_object('ok', false, 'error', 'This link no longer works. Ask for a new one.');
  end if;

  select id into member_id from public.event_members
   where event_id = link.event_id and profile_id = me;
  if member_id is not null then
    -- Already in: make sure the role is attached, and send them to the plan.
    insert into public.member_roles (member_id, role_id) values (member_id, link.role_id)
    on conflict do nothing;
    return jsonb_build_object('ok', true, 'alreadyMember', true);
  end if;

  select count(*) into member_count from public.event_members where event_id = link.event_id;
  if member_count >= 10 then
    return jsonb_build_object('ok', false, 'error', 'This plan already has its ten organisers.');
  end if;

  insert into public.event_members (event_id, profile_id, status)
  values (link.event_id, me, 'active')
  returning id into member_id;

  insert into public.member_roles (member_id, role_id) values (member_id, link.role_id)
  on conflict do nothing;

  insert into public.activities (event_id, actor_id, message, kind)
  values (link.event_id, me, 'joined from an invitation link', 'people');

  return jsonb_build_object('ok', true, 'alreadyMember', false);
end;
$$;

grant execute on function public.public_invite_link(uuid) to anon, authenticated;
grant execute on function public.accept_invite_link(uuid) to authenticated;

-- --------------------------------------------------------------------------
-- Applying a template in one round trip (delta: supabase/apply-template.sql)
-- --------------------------------------------------------------------------
-- APPLYING A TEMPLATE IN ONE ROUND TRIP.
--
-- Creating a plan from a template used to make thirty requests — a role, its capabilities and an activity row for every
-- role, then a responsibility and an activity for every job — sequentially, from the browser. Measured at 28 seconds on
-- a good connection, with a frozen dialog and a disabled button, which reads as a hang and invites a second click.
--
-- The work is the same either way; the round trips were the cost. This does the whole template in one call: roles,
-- their capabilities, the jobs with their deadlines relative to the day, and a single activity entry saying the plan
-- was started from a template.
--
-- SECURITY DEFINER with an explicit capability check, so the caller still needs the rights the RLS policies would have
-- demanded — the function is a shortcut through the network, not through the permissions.

create or replace function public.apply_plan_template(
  p_event_id uuid,
  p_roles jsonb,
  p_jobs jsonb
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  owner_member uuid;
  role_record jsonb;
  job_record jsonb;
  new_role uuid;
  capability text;
  role_ids uuid[] := '{}';
  inserted_roles integer := 0;
  inserted_jobs integer := 0;
  sort integer := 0;
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'Sign in first.');
  end if;
  if not public.has_capability(p_event_id, 'manage_roles') or not public.has_capability(p_event_id, 'manage_responsibilities') then
    return jsonb_build_object('ok', false, 'error', 'You cannot change the work on this plan.');
  end if;

  select id into owner_member from public.event_members
   where event_id = p_event_id and profile_id = me;
  if owner_member is null then
    select id into owner_member from public.event_members where event_id = p_event_id limit 1;
  end if;
  if owner_member is null then
    return jsonb_build_object('ok', false, 'error', 'That plan has no organisers yet.');
  end if;

  for role_record in select * from jsonb_array_elements(coalesce(p_roles, '[]'::jsonb)) loop
    insert into public.roles (event_id, name, description, color, is_owner)
    values (
      p_event_id,
      left(coalesce(role_record->>'name', 'Role'), 40),
      left(coalesce(role_record->>'description', ''), 160),
      coalesce(role_record->>'color', '#4F5F32'),
      false
    )
    returning id into new_role;

    for capability in select jsonb_array_elements_text(coalesce(role_record->'capabilities', '[]'::jsonb)) loop
      insert into public.role_capabilities (role_id, capability)
      values (new_role, capability)
      on conflict do nothing;
    end loop;

    role_ids := role_ids || new_role;
    inserted_roles := inserted_roles + 1;
  end loop;

  for job_record in select * from jsonb_array_elements(coalesce(p_jobs, '[]'::jsonb)) loop
    insert into public.responsibilities (
      event_id, title, notes, assignee_member_id, due_date, due_offset_days, status, sort_order, created_by
    ) values (
      p_event_id,
      left(coalesce(job_record->>'title', 'Job'), 120),
      left(coalesce(job_record->>'notes', ''), 2000),
      owner_member,
      null,
      (job_record->>'offset')::integer,
      'open',
      sort,
      me
    );
    sort := sort + 1;
    inserted_jobs := inserted_jobs + 1;
  end loop;

  insert into public.activities (event_id, actor_id, message, kind)
  values (p_event_id, me, 'started from a template', 'event');

  return jsonb_build_object('ok', true, 'roles', inserted_roles, 'jobs', inserted_jobs);
end;
$$;

grant execute on function public.apply_plan_template(uuid, jsonb, jsonb) to authenticated;

-- --------------------------------------------------------------------------
-- The budget (delta: supabase/budget.sql)
-- --------------------------------------------------------------------------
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

-- --------------------------------------------------------------------------
-- Who a cost is for (delta: supabase/cost-shares.sql)
-- --------------------------------------------------------------------------
-- WHO A COST IS ACTUALLY FOR.
--
-- The first version of the budget split everything equally between every organiser. That is wrong the moment costs are
-- not shared by the same people: on a trip, one person's flight is not a cost the other two should carry, and two tube
-- tickets are not a cost the third should carry. Equal splitting is only correct when every line is for everybody.
--
-- So a cost now lists the people it is FOR. No rows means everybody — which is what the old costs, and the common case,
-- actually mean — and rows mean exactly those people. Settle-up divides each line among its own participants, and the
-- payer is credited the whole amount whatever the split.
--
-- Rows are written when the cost is written, not derived at settlement time. A cost that was shared by the three people
-- who were on the trip stays shared by those three if a fourth organiser joins later: history is not rewritten by
-- somebody accepting an invitation.

create table if not exists public.cost_shares (
  cost_id uuid not null references public.costs (id) on delete cascade,
  member_id uuid not null references public.event_members (id) on delete cascade,
  primary key (cost_id, member_id)
);

create index if not exists cost_shares_member_idx on public.cost_shares (member_id);

alter table public.cost_shares enable row level security;

create policy "cost shares read members" on public.cost_shares
  for select using (
    exists (
      select 1 from public.costs c
       where c.id = cost_shares.cost_id and public.is_event_member(c.event_id)
    )
  );

create policy "cost shares write budget managers" on public.cost_shares
  for all using (
    exists (
      select 1 from public.costs c
       where c.id = cost_shares.cost_id and public.has_capability(c.event_id, 'manage_budget')
    )
  )
  with check (
    exists (
      select 1 from public.costs c
       where c.id = cost_shares.cost_id and public.has_capability(c.event_id, 'manage_budget')
    )
  );

grant select, insert, update, delete on public.cost_shares to authenticated;
revoke all on table public.cost_shares from anon;

/**
 * Who a cost is for, as a set the client can reason about: the explicit participants, or everybody when there are none.
 * Returning the resolved set rather than the raw rows means the client never has to re-derive the "everybody" rule.
 */
create or replace function public.cost_participants(p_cost uuid)
returns uuid[]
language sql security definer stable set search_path = public as $$
  select coalesce(
    (select array_agg(cs.member_id) from public.cost_shares cs where cs.cost_id = p_cost),
    (select array_agg(m.id) from public.costs c join public.event_members m on m.event_id = c.event_id where c.id = p_cost)
  )
$$;

grant execute on function public.cost_participants(uuid) to authenticated;

-- --------------------------------------------------------------------------
-- Settling up (delta: supabase/settlements.sql)
-- --------------------------------------------------------------------------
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
