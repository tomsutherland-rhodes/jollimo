-- Rename seat_mode to mode so it matches the TypeScript property name.
-- The toSnake converter in the store would otherwise send "mode" to a column called "seat_mode".

alter table seats rename column seat_mode to mode;