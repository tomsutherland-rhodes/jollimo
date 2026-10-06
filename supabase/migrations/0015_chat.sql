-- The committee chat. One room per event, for the people who hold a role on it.
--
-- Who said what is stored as the account id and nothing else. The name and the role are worked
-- out when the page is drawn, from the seats, so a rename or someone moving seats updates the
-- whole history and there is no frozen label to go stale. Same idea as steps.done_by_user_id.
create table chat_messages (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  author_user_id uuid not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index chat_messages_event on chat_messages(event_id, created_at);

-- When each person last looked. Lets the room say what is new, and lets the Monday email count
-- it. One row per person per event, made the first time they open the room.
--
-- created_at is not decoration: the store orders every list by it, so a table that is ever
-- listed without one fails at the database. Every other table in the schema has it for that
-- reason. (This one was missing it at first, which is what migration 0016 puts right.)
create table chat_reads (
  id uuid primary key,
  event_id uuid not null references events(id) on delete cascade,
  user_id uuid not null,
  last_read_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);

-- Nothing reaches these from the browser, same as every other table.
alter table chat_messages enable row level security;
alter table chat_reads enable row level security;
