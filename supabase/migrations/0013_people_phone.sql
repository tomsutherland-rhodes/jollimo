-- Add phone number to people, so committee members can share contact details.
--
-- Written with if not exists, like the rest of these files, so running it twice is harmless.
-- Until it has run, adding someone to a seat fails: the form sends a phone column that
-- PostgREST does not know about, and it refuses the insert.

alter table people add column if not exists phone text not null default '';