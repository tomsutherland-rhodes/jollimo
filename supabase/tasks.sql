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
