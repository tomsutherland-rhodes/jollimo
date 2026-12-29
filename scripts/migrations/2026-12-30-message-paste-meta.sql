-- Paste-origin metadata for private messages (the final composer surface that
-- did not yet carry the signal). Only character counts and timestamps are kept;
-- clipboard contents are never captured or sent.
alter table door.messages add column if not exists paste_meta jsonb;

alter table door.messages drop constraint if exists messages_paste_meta_object;
alter table door.messages add constraint messages_paste_meta_object
  check (paste_meta is null or jsonb_typeof(paste_meta) = 'object');

comment on column door.messages.paste_meta is
  'Client-reported paste-origin metadata (character counts and timestamps only; never clipboard content).';

notify pgrst, 'reload schema';
