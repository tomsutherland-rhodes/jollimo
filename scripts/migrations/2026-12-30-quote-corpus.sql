-- Full-text quote corpus: every catalogue unit's complete text, split into
-- word-indexed chunks. Some single units are over a million characters, beyond
-- a safe tsvector; chunks keep the index reliable and let the reader's fixed
-- word indices resolve either side of a boundary.
create table if not exists door.quote_corpus (
  chunk_key text primary key,
  unit_key text not null,
  chunk_index integer not null,
  word_start integer not null,
  word_end integer not null,
  book_slug text not null,
  chapter text not null,
  unit_title text not null,
  book_title text not null,
  author text not null,
  genre text not null default '',
  href text not null,
  text text not null,
  words integer not null default 0,
  tsv tsvector generated always as (to_tsvector('english', text)) stored
);

create unique index if not exists quote_corpus_unit_chunk_idx
  on door.quote_corpus (unit_key, chunk_index);
create index if not exists quote_corpus_unit_range_idx
  on door.quote_corpus (unit_key, word_start, word_end);
create index if not exists quote_corpus_tsv_idx
  on door.quote_corpus using gin (tsv);

-- p_tsquery is built by lib/quote-search.mjs from plain words only
-- (each term is a prefix lexeme, joined with AND). Keeping the tsquery
-- construction in one tested place avoids treating user punctuation as
-- tsquery syntax.
create or replace function door.search_quote_units(p_tsquery text, p_limit integer default 6)
returns table (
  chunk_key text,
  unit_key text,
  word_start integer,
  word_end integer,
  book_slug text,
  chapter text,
  unit_title text,
  book_title text,
  author text,
  genre text,
  href text,
  text text,
  headline text
)
language sql
stable
security definer
set search_path = door, public
as $$
  with q as (
    select to_tsquery('english', coalesce(p_tsquery, '')) as query
  ),
  matches as (
    select
      c.*,
      ts_rank(c.tsv, q.query) as rank
    from door.quote_corpus c
    cross join q
    where q.query <> ''::tsquery
      and c.tsv @@ q.query
  ),
  best as (
    -- One best chunk per unit keeps results varied; the chunk's word_start is
    -- added to local indices so the quote still points at the full unit.
    select distinct on (unit_key) *
    from matches
    order by unit_key, rank desc, chunk_index asc
  ),
  top as (
    select *
    from best
    order by rank desc, char_length(text) asc, book_title asc, chapter asc
    limit least(greatest(coalesce(p_limit, 6), 1), 12)
  )
  select
    t.chunk_key, t.unit_key, t.word_start, t.word_end,
    t.book_slug, t.chapter, t.unit_title, t.book_title, t.author, t.genre, t.href, t.text,
    ts_headline(
      'english',
      t.text,
      q.query,
      'StartSel=⟦, StopSel=⟧, MaxWords=34, MinWords=16, MaxFragments=0, ShortWord=1, HighlightAll=false'
    ) as headline
  from top t
  cross join q
  order by
    t.rank desc,
    char_length(t.text) asc,
    t.book_title asc,
    t.chapter asc;
$$;

revoke all on function door.search_quote_units(text, integer) from public;
grant execute on function door.search_quote_units(text, integer) to service_role;

notify pgrst, 'reload schema';
