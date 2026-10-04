-- Fourth pass. Record who completed a step, so work is legible across the team.
-- Plain uuid, no foreign key, matching people.user_id. Older rows stay null.
alter table steps add column if not exists done_by_user_id uuid;

create index if not exists steps_done_by on steps(done_by_user_id);