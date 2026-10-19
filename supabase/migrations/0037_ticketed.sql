-- 0037: whether this event has tickets at all.
--
-- The switches in 0036 said WHAT a ticket is (a place or a head) and WHO carries Jollimo's 5%. They did not
-- say whether there are tickets — so the create form offered ticketing to a weekend among friends, where
-- money is a cost being split rather than a sale. This is the fact that question needed.
--
-- Absent means no tickets, which is every event made before this column and every "for us" event that is
-- not a type that sells. Tickets exist only where money changes hands for admission: an event arranged for
-- other people, or a party whose organiser answered yes to "do people pay to come?".

alter table events add column if not exists ticketed boolean;

comment on column events.ticketed is
  'This event sells tickets, so it has prices, orders and a door list. Null means it does not: money is a
   cost being split between the people on it.';
