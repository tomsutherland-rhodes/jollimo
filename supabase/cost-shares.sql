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
