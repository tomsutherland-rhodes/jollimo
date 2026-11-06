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
