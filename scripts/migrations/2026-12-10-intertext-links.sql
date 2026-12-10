-- Human-authored intertextual links: two anchored passages, a relation and evidence.
create extension if not exists pgcrypto;

create table if not exists door.intertext_links (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references door.accounts(id) on delete cascade,
  source_book text not null,
  source_unit text not null,
  source_from integer not null check (source_from >= 0),
  source_to integer not null check (source_to >= source_from),
  source_quote text not null,
  target_book text not null,
  target_unit text not null,
  target_from integer not null check (target_from >= 0),
  target_to integer not null check (target_to >= target_from),
  target_quote text not null,
  relation text not null check (relation in ('echo', 'source', 'answer', 'translation', 'adaptation')),
  evidence text not null,
  status text not null default 'listed' check (status in ('listed', 'contested', 'removed')),
  created_at timestamptz not null default now(),
  constraint intertext_not_self check (not (source_book = target_book and source_unit = target_unit))
);

create unique index if not exists intertext_links_once
  on door.intertext_links (account_id, source_book, source_unit, source_from, source_to, target_book, target_unit, target_from, target_to, relation);

create index if not exists intertext_links_source
  on door.intertext_links (source_book, source_unit, created_at desc);

create index if not exists intertext_links_target
  on door.intertext_links (target_book, target_unit, created_at desc);
