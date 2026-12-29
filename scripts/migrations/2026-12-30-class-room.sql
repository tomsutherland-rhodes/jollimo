-- One class-wide room per Club. The old class-board and per-book chat rows are
-- intentionally left in place for migration/audit; these are the room tables.
create table if not exists door.room_messages (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references door.sections(id) on delete cascade,
  author_id uuid not null references door.accounts(id) on delete cascade,
  parent_id uuid null references door.room_messages(id) on delete cascade,
  client_id text null,
  kind text not null default 'message' check (kind in ('message', 'poll')),
  body text not null default '',
  segments jsonb not null default '[]'::jsonb check (jsonb_typeof(segments) = 'array'),
  poll jsonb null,
  paste_meta jsonb null check (paste_meta is null or jsonb_typeof(paste_meta) = 'object'),
  pinned boolean not null default false,
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz null,
  deleted_at timestamptz null
);

create index if not exists room_messages_section_created_idx
  on door.room_messages (section_id, created_at);
create index if not exists room_messages_parent_created_idx
  on door.room_messages (parent_id, created_at);
create unique index if not exists room_messages_client_idx
  on door.room_messages (section_id, author_id, client_id)
  where client_id is not null;

create table if not exists door.room_poll_votes (
  message_id uuid not null references door.room_messages(id) on delete cascade,
  account_id uuid not null references door.accounts(id) on delete cascade,
  option_index integer not null check (option_index >= 0),
  created_at timestamptz not null default now(),
  primary key (message_id, account_id)
);

create table if not exists door.room_endorsements (
  message_id uuid not null references door.room_messages(id) on delete cascade,
  teacher_id uuid not null references door.accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, teacher_id)
);

create table if not exists door.room_events (
  seq bigint generated always as identity primary key,
  section_id uuid not null references door.sections(id) on delete cascade,
  message_id uuid null,
  actor_id uuid null,
  kind text not null,
  created_at timestamptz not null default now()
);

create index if not exists room_events_section_seq_idx
  on door.room_events (section_id, seq);

notify pgrst, 'reload schema';
