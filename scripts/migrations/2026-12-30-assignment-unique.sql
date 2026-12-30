-- One active assignment per Club, text and unit. Keep the oldest active row,
-- archive duplicates, then enforce the rule for concurrent submissions.
with ranked as (
  select ctid, row_number() over (partition by section_id, book, unit order by created_at asc, id asc) as rn
  from door.assignments
  where archived = false
)
update door.assignments a
set archived = true
from ranked r
where a.ctid = r.ctid and r.rn > 1;

create unique index if not exists assignments_active_unique
  on door.assignments (section_id, book, unit)
  where archived = false;

notify pgrst, 'reload schema';
