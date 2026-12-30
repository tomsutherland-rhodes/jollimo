-- Give assignments a stable unit identity (book::ordinal) so duplicate titles
-- and moved units cannot collide. Legacy rows keep unit_key null and match by
-- exact title. The active-assignment identity prefers unit_key when present.
alter table door.assignments add column if not exists unit_key text;

drop index if exists door.assignments_active_unique;
create unique index if not exists assignments_active_unique
  on door.assignments (section_id, book, coalesce(unit_key, unit))
  where archived = false;

notify pgrst, 'reload schema';
