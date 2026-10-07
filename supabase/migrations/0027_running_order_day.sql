-- Which day of a multi-day event a running order line belongs to.
--
-- The running order was one list per event, which is right for the usual kind of event and wrong for
-- a show over three nights: each night has its own doors, its own speeches and its own pack down. A
-- line with no day is on the first day, so nothing already stored has to be touched and every
-- existing event reads exactly as it did.
--
-- Written only when an event runs over more than one day, so a one-day event never mentions the
-- column. See lib/order.ts.
alter table running_order add column if not exists day integer;
