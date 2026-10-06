-- chat_reads was created without created_at, and the store orders every list by that column, so
-- the Monday email — the only thing that lists read marks — failed with:
--
--   chat_reads: column chat_reads.created_at does not exist
--
-- Every other table has created_at for exactly this reason. 0015 has been corrected, so a fresh
-- install gets it first time; this brings a database that already ran 0015 into line.

alter table chat_reads add column if not exists created_at timestamptz not null default now();
