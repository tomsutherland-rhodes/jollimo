-- Canon Atlas reader state.
--
-- reading.seconds is deliberately capped at each leaf's required time. The
-- Atlas needs the uncapped visible seconds behind the 45-second work floor and
-- the 5-minute gateway floor, so attention is stored separately.

create table if not exists door.atlas_attention (
  account_id uuid not null references door.accounts(id) on delete cascade,
  book text not null,
  unit text not null,
  seconds double precision not null default 0 check (seconds >= 0),
  last_beat timestamptz not null default now(),
  primary key (account_id, book, unit)
);

create index if not exists atlas_attention_account
  on door.atlas_attention (account_id, book);

create table if not exists door.atlas_clearances (
  account_id uuid not null references door.accounts(id) on delete cascade,
  box text not null check (box in ('england', 'usa', 'africa', 'australia', 'india', 'world')),
  gateway_book text not null,
  attention_seconds double precision not null default 0 check (attention_seconds >= 0),
  cleared_at timestamptz not null default now(),
  primary key (account_id, box)
);
