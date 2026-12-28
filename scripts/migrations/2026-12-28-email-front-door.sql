-- Email front door: a verified email address on account rows, and a token kind so a verification link
-- can never be spent as a password-reset link (or the other way round).
alter table door.accounts add column if not exists email text;
alter table door.accounts add column if not exists email_verified_at timestamptz;
create unique index if not exists accounts_email_unique on door.accounts (lower(email)) where email is not null;
alter table door.seat_tokens add column if not exists kind text;
-- The password chosen on a signup attempt travels with that signup's confirmation link. Whichever link is
-- confirmed sets the password; older links cannot be used to force an old password on a verified account.
alter table door.seat_tokens add column if not exists pending_password_hash text;

-- Front-door throttles that survive between serverless instances and cold starts.
create table if not exists door.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0
);
alter table door.rate_limits enable row level security;

create or replace function door.rate_hit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = door, public
as $$
declare
  v_now timestamptz := now();
  v_count integer;
begin
  insert into door.rate_limits as rl (key, window_start, count)
  values (p_key, v_now, 1)
  on conflict (key) do update
    set count = case
          when rl.window_start <= v_now - make_interval(secs => p_window_seconds::double precision) then 1
          else rl.count + 1
        end,
        window_start = case
          when rl.window_start <= v_now - make_interval(secs => p_window_seconds::double precision) then v_now
          else rl.window_start
        end
  returning rl.count into v_count;
  -- Keep the table small without needing a cron job.
  if random() < 0.02 then
    delete from door.rate_limits where window_start < v_now - interval '1 day';
  end if;
  return v_count > p_max;
end;
$$;

revoke all on function door.rate_hit(text, integer, integer) from public;
grant execute on function door.rate_hit(text, integer, integer) to service_role;

-- Ask Supabase's REST layer to pick up the new function and columns without a restart.
notify pgrst, 'reload schema';
