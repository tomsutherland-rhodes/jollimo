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

  -- primary_role_id is NOT NULL: the role the link carries is the role they join with.
  insert into public.event_members (event_id, profile_id, status, primary_role_id)
  values (link.event_id, me, 'active', link.role_id)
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
