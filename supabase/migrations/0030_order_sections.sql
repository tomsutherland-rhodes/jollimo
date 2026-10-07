-- What this committee calls its running order, and how many parts its day has.
--
-- Jollimo stamps a running order in three parts: Setup, The event, Pack down. That is right for a
-- wedding and wrong for a braai with no pack down at all, or for a show over three nights whose middle
-- part is a different show each night. So the name of the thing, the names of its parts and the number
-- of them are the committee's, and Jollimo's three are only where every event starts.
--
-- The parts are one jsonb array of { key, name, guests }: key so a line still knows which part it is
-- in when the name changes, guests so that the public page can show the event itself without showing
-- the setting up. The three keys Jollimo's templates use are setup, main and packdown, so every line
-- stamped before this existed still lands in the right part.
--
-- Null on every event that exists today, which means the three as they are. Written only when a
-- committee changes something, so an ordinary event never mentions these columns. See lib/order.ts.
alter table events add column if not exists running_order_name text;
alter table events add column if not exists running_order_sections jsonb;
