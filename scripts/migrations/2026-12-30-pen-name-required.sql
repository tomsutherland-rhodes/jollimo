-- Every account must have a pen name for peer-facing display. Admin
-- identification uses the user code (code_sealed), not the pen name.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'accounts_pen_name_required' and conrelid = 'door.accounts'::regclass
  ) then
    alter table door.accounts
      add constraint accounts_pen_name_required
      check (pen_name is not null and btrim(pen_name) <> '');
  end if;
end
$$;

notify pgrst, 'reload schema';
