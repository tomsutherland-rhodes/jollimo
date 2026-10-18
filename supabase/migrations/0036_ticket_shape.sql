-- 0036: how the tickets work, as two switches on the event.
--
-- Both are stored as a fact about the event rather than as a setting on a page, because both are decided
-- when the event is made and both change what a ticket IS:
--
--   seated       a ticket is a place, with a name and a dietary note on it (a table of eight is one order
--                and eight attendees, and the door list is a roll-call). Not seated: a ticket is a head,
--                and the door needs a count.
--
--   pass_fee_on  who carries Jollimo's 5% of the ticket — the buyer, as a line of their own at checkout,
--                or the organiser out of what they receive. Absent means the organiser carries it, which is
--                the choice somebody has to make deliberately rather than fall into.
--
-- Absent columns are absent facts, the same rule the rest of this table follows: an event on a database
-- that has not had this migration is an unseated event whose organiser carries the fee, which is exactly
-- what every event was before the columns existed.

alter table events add column if not exists seated boolean;
alter table events add column if not exists pass_fee_on boolean;

comment on column events.seated is
  'A ticket is a place with a name on it, rather than a head. Null means not seated.';
comment on column events.pass_fee_on is
  'Jollimo''s 5% is added to the buyer''s total instead of coming out of the organiser''s proceeds. Null
   means the organiser carries it.';
