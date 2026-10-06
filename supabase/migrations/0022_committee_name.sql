-- What this event calls the people running it. Jollimo says "the committee" until somebody gives it
-- a name of their own, which is what the settings page is for.
--
-- Null on every event that exists today, and only ever written when a name is given or cleared, so
-- an event that has never had one never mentions the column.
alter table events add column if not exists committee_name text;
