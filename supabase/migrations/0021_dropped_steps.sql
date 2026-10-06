-- A job Jollimo suggested that this committee decided not to do.
--
-- It leaves every page the way a deleted step would, but the row stays: it can be put back, and
-- Jollimo can notice what a committee always drops. Null on everything else, which is every step
-- that exists today, so nothing changes for them.
alter table steps add column if not exists dropped_at timestamptz;
