-- Complete erasure of one reader account and every row that identifies or
-- contains their content. PostgREST FKs alone are not enough: several tables
-- use ON DELETE SET NULL (events, definitions, actor columns) or have no FK at
-- all (room_events.actor_id), which left free text behind after deletion.
--
-- Called only by the service role through POST /rpc/erase_account.
create or replace function door.erase_account(p_account uuid)
returns jsonb
language plpgsql
security definer
set search_path = door, pg_catalog
as $$
declare
  c jsonb := '{}'::jsonb;
  n integer;
  is_op boolean;
begin
  if p_account is null then
    raise exception 'account required';
  end if;
  select is_operator into is_op from door.accounts where id = p_account;
  if is_op is null then
    return jsonb_build_object('ok', false, 'error', 'account not found');
  end if;
  if is_op then
    raise exception 'operator account cannot be erased';
  end if;

  delete from door.events where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('events', n);

  delete from door.room_events where actor_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('room_events', n);

  delete from door.notifications where account_id = p_account or actor_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('notifications', n);

  delete from door.enrolment_tokens where account_id = p_account or created_by = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('enrolment_tokens', n);

  delete from door.definitions where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('definitions', n);

  delete from door.club_texts where added_by = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('club_texts', n);

  delete from door.structure_marks where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('structure_marks', n);

  delete from door.chat_messages where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('chat_messages', n);

  delete from door.challenges where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('challenges', n);

  delete from door.claims where created_by = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('claims', n);

  delete from door.flags where reviewed_by = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('flags_reviewed', n);

  delete from door.reviews where reviewed_by = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('reviews', n);

  delete from door.messages where reader_id = p_account or sender_id = p_account or steward_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('messages', n);

  delete from door.room_messages where author_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('room_messages', n);

  delete from door.notes where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('notes', n);

  delete from door.reading where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('reading', n);

  delete from door.intertext_links where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('intertext_links', n);

  delete from door.lifts where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('lifts', n);

  delete from door.traces where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('traces', n);

  delete from door.votes where voter_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('votes', n);

  delete from door.definition_votes where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('definition_votes', n);

  delete from door.room_poll_votes where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('room_poll_votes', n);

  delete from door.room_endorsements where teacher_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('room_endorsements', n);

  delete from door.push_subscriptions where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('push_subscriptions', n);

  delete from door.sessions where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('sessions', n);

  delete from door.devices where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('devices', n);

  delete from door.seat_tokens where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('seat_tokens', n);

  delete from door.section_memberships where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('memberships', n);

  delete from door.club_members where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('club_members', n);

  delete from door.atlas_attention where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('atlas_attention', n);

  delete from door.atlas_clearances where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('atlas_clearances', n);

  delete from door.standing where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('standing', n);

  delete from door.data_requests where account_id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('data_requests', n);

  delete from door.accounts where id = p_account;
  get diagnostics n = row_count; c := c || jsonb_build_object('accounts', n);

  return c || jsonb_build_object('ok', true);
end
$$;

revoke all on function door.erase_account(uuid) from public;
grant execute on function door.erase_account(uuid) to service_role;

-- Checkpoint AI drafts used to be written with no account_id and free text in
-- meta. Link the ones whose checkpoint still exists, then drop the rest.
update door.events e
set account_id = n.account_id
from door.notes n
where e.kind = 'checkpoint-draft'
  and e.account_id is null
  and e.meta->>'checkpoint' = n.id::text
  and n.account_id is not null;

delete from door.events e
where e.kind = 'checkpoint-draft'
  and e.account_id is null;

notify pgrst, 'reload schema';
