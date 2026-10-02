-- Fifth pass. Joe picks an icon and a header for his event.
alter table events add column if not exists icon text not null default '';
alter table events add column if not exists header text not null default '';
-- Photos go in a public bucket called headers. Create it in the dashboard (Storage, New bucket, public), or run:
insert into storage.buckets (id, name, public) values ('headers', 'headers', true) on conflict (id) do nothing;
