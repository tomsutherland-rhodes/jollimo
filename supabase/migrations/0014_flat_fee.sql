-- One fee, the same for every event: S$50, charged in Singapore dollars, and shown in the
-- owner's budget in the event's own currency at the live rate.
--
-- There is no small / medium / large any more. The app no longer reads or writes these two
-- columns; the tier code is gone from src/lib/types.ts, src/lib/knowledge/index.ts and
-- src/lib/stamp.ts.
--
-- RUN THIS BEFORE DEPLOYING THAT CODE. Both columns are NOT NULL and have no default, so an
-- insert that does not mention them is refused. Starting an event on the new code without this
-- fails with:
--
--   null value in column "fee_tier" of relation "events" violates not-null constraint
--
-- (Checked against the live database on 6 October 2026: that error was still being thrown, so
-- this had not been run.) Older rows keep whatever they said, which nothing reads.
--
-- After this has run the columns are inert: a default for anything that still inserts without
-- them, and no NOT NULL left to enforce. Drop them whenever you are ready:
--
--   alter table events drop column fee_tier;
--   alter table fees drop column tier;

alter table events alter column fee_tier set default 'flat';
alter table events alter column fee_tier drop not null;
alter table fees alter column tier set default 'flat';
alter table fees alter column tier drop not null;
