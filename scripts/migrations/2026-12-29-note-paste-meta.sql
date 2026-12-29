-- Paste-origin metadata for annotations and comments.
-- Only counts and timestamps are stored; clipboard contents are never captured or sent.
alter table door.notes add column if not exists paste_meta jsonb;

alter table door.notes drop constraint if exists notes_paste_meta_object;
alter table door.notes add constraint notes_paste_meta_object
  check (paste_meta is null or jsonb_typeof(paste_meta) = 'object');

comment on column door.notes.paste_meta is
  'Client-reported paste-origin metadata (character counts and timestamps only; never clipboard content).';

notify pgrst, 'reload schema';
