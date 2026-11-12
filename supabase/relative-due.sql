-- RELATIVE DEADLINES.
--
-- A job's date was always absolute, so moving the plan broke the plan: "book the restaurant by 12 November" stayed
-- on 12 November when the trip moved to December. Most planning failures are that exact mistake.
--
-- A job can now be due "2 weeks before the day". The offset is stored; the date is derived. Nothing has to be
-- rewritten when the plan's dates change, and nothing can get out of step, because there is only one place the
-- answer comes from.
--
-- due_offset_days is negative for "before the day" (-14 = two weeks before), 0 for the day itself, positive for
-- after (a thank-you note is +2). When it is set, due_date is ignored.

alter table public.responsibilities add column if not exists due_offset_days integer;
