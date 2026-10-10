-- Who an event is for.
--
--   'us'    it is for me and the people coming — we plan it together, and everybody answers for
--           themselves. This is what every event in the table already is, which is why it defaults
--           to that rather than to null.
--   'them'  I am arranging it FOR other people — a school trip, a party for somebody else, a
--           wedding I am running. The people may answer if they are sent a link, but they are not
--           required to for the thing to be finished, because they never signed up to this app.
--
-- The column is on the ROW rather than in the plan, and that is deliberate: it decides who may
-- press, whose money the figures are, and what gates the printed artifact. Those are questions
-- about an event's relation to its people, not about the domain it happens to be in — so a wedding
-- module works the same way whether it is your own wedding or one you are arranging for a client.
alter table events add column if not exists audience text not null default 'us';

comment on column events.audience is
  'Who the event is for: us (planned together) or them (arranged for other people).';
