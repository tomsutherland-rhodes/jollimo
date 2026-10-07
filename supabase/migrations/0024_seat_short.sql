-- The one line under a role's name: "Runs the whole thing", "Looks after the money".
--
-- Jollimo writes one for each of the ten roles. Where a committee would say it differently — on a
-- trip the ops role is "Drives the van", not "Sets it up and packs it down" — this is theirs, and
-- the roles sheet reads it in place of Jollimo's.
--
-- Null on every seat that exists today, and only ever written when somebody writes one or clears it.
alter table seats add column if not exists short text;
