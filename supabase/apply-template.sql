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

    -- Trusted with the work, trusted with what it costs: the same rule the budget's backfill applied to old plans.
    if exists (
      select 1 from public.role_capabilities
       where role_id = new_role and capability = 'manage_responsibilities'
    ) then
      insert into public.role_capabilities (role_id, capability)
      values (new_role, 'manage_budget')
      on conflict do nothing;
    end if;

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
