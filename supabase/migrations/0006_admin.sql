-- A site owner can see every event that is being planned, and nothing else.
--
-- Deliberately one boolean and no grants of any kind. The admin pane reads
-- aggregates computed in lib/admin.ts; it never reads guest lists, budgets,
-- messages, or step wording, so there is nothing here to grant access to.
-- The check is server side in requireAdmin(), the same shape as accessTo().
alter table accounts add column if not exists is_admin boolean not null default false;

-- The site owner. Anyone else has to be promoted deliberately, on purpose.
update accounts set is_admin = true where email = 'tom.sutherland.rhodes@gmail.com';