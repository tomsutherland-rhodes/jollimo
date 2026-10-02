-- Third pass. An event can have its fee waived by a code.
alter table events add column if not exists comped boolean not null default false;
