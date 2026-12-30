-- A captured operator TOTP code must not work twice inside its ±1-step window.
-- Each successful step is consumed atomically and only a strictly newer step
-- is accepted for that account.
create table if not exists door.operator_totp_uses (
  account_id uuid primary key references door.accounts(id) on delete cascade,
  last_step bigint not null,
  updated_at timestamptz not null default now()
);

create or replace function door.consume_operator_totp(p_account uuid, p_step bigint)
returns boolean
language plpgsql
security definer
set search_path = door, pg_catalog
as $$
declare
  changed integer;
begin
  insert into door.operator_totp_uses (account_id, last_step)
  values (p_account, p_step)
  on conflict (account_id) do update
    set last_step = excluded.last_step,
        updated_at = now()
    where door.operator_totp_uses.last_step < excluded.last_step;
  get diagnostics changed = row_count;
  return changed > 0;
end
$$;

revoke all on function door.consume_operator_totp(uuid, bigint) from public;
grant execute on function door.consume_operator_totp(uuid, bigint) to service_role;

notify pgrst, 'reload schema';
