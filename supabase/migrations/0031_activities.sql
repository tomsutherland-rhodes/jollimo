-- An activity in a plan can be a thing in its own right: what it involves, where it is, whether
-- travellers choose it or everybody is in, and who said yes. And it can carry its own breakaway budget.
--
-- A weekend away is a set of activities rather than a day everybody does all of. Some of it is the
-- whole group (the coach, the group dinner) and some of it is optional (the wine tasting, the long
-- walk), and the optional ones come with their own cost that only the people doing them share.
--
-- signup        true when travellers choose this one. Null or false means everybody who is coming is in.
-- going_ids     the ids of the traveller rows who said yes, as jsonb, the same shape as seats.person_ids.
--               Only meaningful for a signup activity; everybody counts as in for the others.
-- activity_id   on the money line, so a breakaway budget lives with the money rather than beside it:
--               it counts in the totals, it appears in the report and nobody has to keep two numbers in
--               step. One money line per activity at most, which the code enforces rather than the
--               database, because a unique index on a nullable column is a bigger hammer than this needs.

alter table running_order add column if not exists note text;
alter table running_order add column if not exists place text;
alter table running_order add column if not exists signup boolean;
alter table running_order add column if not exists going_ids jsonb;
alter table money_lines add column if not exists activity_id text;
