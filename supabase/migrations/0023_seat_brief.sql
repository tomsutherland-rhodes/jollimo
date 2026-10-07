-- What this role is for on this event, in the committee's own words.
--
-- Jollimo writes a brief for each of the ten roles and most events keep it. Where a committee does
-- it differently — the treasurer is really the ticket desk, the ops role is one person with a van —
-- this is theirs, and the brief page, the roles sheet and the invitation email all read it.
--
-- Null on every seat that exists today, and only ever written when somebody writes one or clears it.
alter table seats add column if not exists brief text;
