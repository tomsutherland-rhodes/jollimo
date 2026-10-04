-- Allow Joe to adjust the vertical crop of the header photo.
-- 0 = top, 50 = centre, 100 = bottom. Default 50.

alter table events add column header_focus integer not null default 50;