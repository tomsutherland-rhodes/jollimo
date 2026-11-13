-- EXECUTE, BUT ONLY WHERE IT IS MEANT.
--
-- The audit found twenty-five functions in the public schema, all SECURITY DEFINER or trigger helpers, and all of them
-- carrying the default EXECUTE grant to PUBLIC — so `anon` could at least attempt every one of them through
-- /rest/v1/rpc. Most are trigger functions or policy helpers; they are not an API.
--
-- This locks the whole schema down and then hands back, by name, exactly what is meant to be callable:
--
--   * PUBLIC API (anon and authenticated): the five read/vote functions a link-holder needs
--   * SIGNED IN: the policy helpers, accepting an invitation, applying a template, transferring ownership
--   * NOTHING: every trigger function and every internal helper
--
-- The default is now denial, and adding a function to the public API is a deliberate line in this file rather than an
-- accident of creation order.

do $$
declare
  fn record;
begin
  for fn in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
  loop
    execute format('revoke all on function public.%I(%s) from public, anon, authenticated', fn.proname, fn.args);
  end loop;
end $$;

-- What a person with a link can do without an account.
grant execute on function public.public_plan(text) to anon, authenticated;
grant execute on function public.public_guest(uuid) to anon, authenticated;
grant execute on function public.public_invite_link(uuid) to anon, authenticated;
grant execute on function public.public_date_poll(text, uuid) to anon, authenticated;
grant execute on function public.guest_rsvp(uuid, text, integer, text) to anon, authenticated;
grant execute on function public.date_vote(text, uuid, uuid, text, text) to anon, authenticated;

-- What a signed-in organiser can do. The policy helpers are needed because policies evaluate as the caller.
grant execute on function public.is_event_member(uuid) to authenticated;
grant execute on function public.is_event_owner(uuid) to authenticated;
grant execute on function public.is_event_colleague(uuid) to authenticated;
grant execute on function public.has_capability(uuid, public.capability) to authenticated;
grant execute on function public.accept_invite_link(uuid) to authenticated;
grant execute on function public.apply_plan_template(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.transfer_event_ownership(uuid, uuid) to authenticated;

-- Stripe's event log is written by the webhook with the service key and read by nobody else.
revoke all on table public.stripe_events from anon, authenticated;
