-- Replace boolean enabled with a three-state mode, and add per-event seat name override.
-- in_house = Jollimo manages it (the old enabled=true)
-- outsourced = someone else handles it (new state)
-- off = not needed for this event type (the old enabled=false)

alter table seats add column seat_mode text not null default 'in_house';
alter table seats add column name text; -- per-event seat name override, null means use the global name

-- Backfill: enabled=true → in_house, enabled=false → off
update seats set seat_mode = 'in_house' where enabled = true;
update seats set seat_mode = 'off' where enabled = false;

-- The enabled column is now redundant. Drop it.
alter table seats drop column enabled;