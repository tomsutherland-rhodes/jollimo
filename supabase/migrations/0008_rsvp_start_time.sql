-- When to reply, and when the day actually starts. Both are per event and both are optional,
-- because not every event has a reply deadline worth publishing.
alter table events add column if not exists rsvp_by date;
alter table events add column if not exists start_time text;