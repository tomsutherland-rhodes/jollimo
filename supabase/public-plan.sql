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
      'accent', e.accent,
      'collectingDates', e.collecting_dates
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
