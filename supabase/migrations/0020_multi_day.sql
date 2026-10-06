-- Events that run over more than one day.
--
-- A festival is three days; a show is three nights. Until now everything thought in one day: the
-- calendar put a four hour block on the first date, and a running event was described as "1 days
-- ago" from its second morning.
--
-- Nullable, and null means the usual single day. The app only writes this column when somebody
-- actually sets an end date, so an ordinary event never depends on this having been run.

alter table events add column if not exists end_date date;
