-- One press back.
--
-- Every plan write in this app goes through savePlan(), and this is the column that makes a write
-- undoable: the plan AS IT WAS, kept beside the plan as it is now. Undo swaps the two — what is on
-- the event goes in here and what was in here goes on the event — which is why redo needs no second
-- mechanism, no stack, and no second column. A second press is the same press.
--
--   { "data": <the plan>, "endDate": <YYYY-MM-DD or null>, "headcount": <number> }
--
-- Three fields and not one, because a plan write changes them together: saveDetails() re-fits the
-- plan's days to the new length, so putting the plan back without putting the last day back would
-- leave an event whose dates and whose days disagree about how long it is. Every write records all
-- three whatever it touched, because "the way it was" is one fact rather than a list of the fields
-- somebody happened to change.
--
-- It is the plan and the row's own two figures, and it is NOT the whole row: the event's name, its
-- place and its currency are not in here, so undoing a change to those words would leave the name
-- where the change left it. Deliberate for now — they are the fields nobody loses work over — and
-- written down here so that the second person to read this column knows it was a decision.
--
-- Nullable and never backfilled, the compatibility rule this project has always used: every event
-- already on the database keeps its row and gains a null, and null means exactly what it says —
-- there is nothing to undo. Nothing reads it except the editor.
--
-- jsonb rather than json, for the reason 0032 gives: the shape is read by key.
alter table events add column if not exists undo_point jsonb;

comment on column events.undo_point is
  'The plan before the last change: {data, endDate, headcount}. Null means there is nothing to undo.';
