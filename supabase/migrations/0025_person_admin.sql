-- Somebody who can run the whole event, not just their own role.
--
-- A seat holder works the event: the money, the guests, the steps. This is the owner's own power —
-- the roles, the event's details, who is on it — handed to one person, for one event only. The
-- person row already belongs to the event, so the flag does too.
--
-- False on everybody who exists today, and only ever written when somebody is handed it or gives it
-- back. See migration 0025.
alter table people add column if not exists is_admin boolean not null default false;
