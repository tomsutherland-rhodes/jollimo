-- The currency an amount is actually in, on the amount itself.
--
-- An event has one currency, and that was enough while all of an event's money was in one place. It is
-- not: a committee in Beijing spends yuan on the venue, the ice and the posters, and takes ticket
-- money in Singapore dollars, because that is the only card currency this platform can charge. The
-- alternative was a currency converter, and converting a number that was really paid in yuan into
-- dollars produces a figure that matches no receipt, drifts with the rate, and cannot be added to
-- anything else anyway.
--
-- So the currency travels with the amount. Null means the event's own currency, which is every row
-- that exists today: nothing changes for them, nothing needs backfilling, and holding one currency
-- still costs nothing in the ordinary case.
--
-- Written only when a line or a tier is in a currency other than the event's, so an ordinary event
-- never mentions these columns. See lib/money.ts.
alter table money_lines  add column if not exists currency text;
alter table ticket_tiers add column if not exists currency text;
alter table ticket_orders add column if not exists currency text;

-- Jollimo's fee is charged in Singapore dollars, and its line was stamped with the converted figure so
-- that a budget in another currency still added up - which is why a yuan event's fee line reads ¥260
-- for a S$50 charge. Now that the line can say what it is, say it: S$50, in SGD.
--
-- A waived fee (a comped event) is 0 and keeps its 0: only the currency is said.
update money_lines set currency = 'SGD' where is_fee = true;
update money_lines set budget = 50, promised = 50 where is_fee = true and budget > 0;
