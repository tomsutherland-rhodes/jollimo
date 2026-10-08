-- 0032 — where an event keeps its plan.
--
-- Until now the app has had events with no content: a name, a date, a type. This is the column the
-- type's plan goes in. Travel writes a trip pack here; a future module writes whatever its own shape
-- is. The app never reads inside it except through the module that wrote it.
--
-- Nullable and written only when set, so nothing that exists is touched: every event already on the
-- database keeps its row and gains a null. The compatibility rule this project has always used.
--
-- jsonb rather than json, because the shape is queried by key rather than kept as text, and jsonb
-- is the one Postgres indexes.
--
-- Nothing here drops the old product's columns (fee_tier, trial_state, is_live, comped, icon,
-- header, header_focus, rsvp_by, start_time, committee_name, ticketing_off, running_order_name,
-- running_order_sections, calendar_token). Dropping is a second, irreversible decision and the app
-- reads none of them.

alter table events add column if not exists data jsonb;
