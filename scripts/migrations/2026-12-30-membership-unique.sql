-- Only one active membership per account per Club. Keep the earliest row and
-- end accidental duplicates, then enforce the rule with a partial unique index.
with ranked as (
  select ctid, row_number() over (partition by section_id, account_id order by started_at asc, ctid asc) as rn
  from door.section_memberships
  where ended_at is null
)
update door.section_memberships m
set ended_at = now()
from ranked r
where m.ctid = r.ctid and r.rn > 1;

create unique index if not exists section_memberships_active_unique
  on door.section_memberships (section_id, account_id)
  where ended_at is null;

notify pgrst, 'reload schema';
