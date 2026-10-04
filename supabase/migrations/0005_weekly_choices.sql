-- Fifth pass. Let each person decide what the three things this week actually are.
--
-- Two-way on purpose. picked true is in my three; picked false is one I looked at and
-- do not want this week. Without the false, removing a step just lets the due-date
-- sort hand it straight back and the list could never be edited.
create table if not exists weekly_choices (
    id uuid primary key,
    event_id uuid not null references events(id) on delete cascade,
    step_id uuid not null references steps(id) on delete cascade,
    user_id uuid not null,
    picked boolean not null default true,
    position integer not null default 0,
    created_at timestamptz not null default now(),
    unique (step_id, user_id)
  );

create index if not exists weekly_choices_event_user on weekly_choices(event_id, user_id);

-- Same as every other table. No policies: the service role bypasses RLS and the server
-- decides who may see which event, so anon and authenticated get nothing. Without this,
-- the public anon key could read everyone's picks and user ids straight off PostgREST.
alter table weekly_choices enable row level security;