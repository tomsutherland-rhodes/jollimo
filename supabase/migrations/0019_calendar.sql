-- A shared calendar per event, for subscribing in Google, Outlook or Apple.
--
-- The feed carries its own token in the url, because a calendar client has no session and cannot
-- sign in. It is a different token from public_token on purpose: the public page is for guests,
-- and the committee's calendar has the internal deadlines and the meetings on it.
--
-- Existing events get one now, so nothing needs a write on the first read. gen_random_uuid is
-- built into Postgres 13 and up, and a 32 character hex string is the same order of unguessable as
-- the tokens the app makes itself.

alter table events add column if not exists calendar_token text;

update events set calendar_token = replace(gen_random_uuid()::text, '-', '') where calendar_token is null;

create unique index if not exists events_calendar_token_key on events (calendar_token);
