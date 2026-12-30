-- Persist the model's one-line rationale with a flag; the review UI already
-- expects this column, so omitting it previously discarded the rationale.
alter table door.flags add column if not exists rationale text;

notify pgrst, 'reload schema';
