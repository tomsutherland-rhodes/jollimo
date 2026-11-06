-- NAMES THAT LOOK LIKE NAMES.
--
-- Profiles were created straight from the email address: tom.sutherland.rhodes, leesagec, joe.eval.mw4wd1vw. Those
-- strings then appear everywhere a person does — the organiser stack, the activity log, the responsibility rows, and
-- on the read-only page somebody sends to their family. It reads like a database leak, and it is the first thing a
-- stranger sees of the people in a plan.
--
-- Two functions and a backfill. The trigger now prefers a name supplied at sign-up, falls back to something derived
-- from the address, and never leaves the initials empty or made of punctuation.

create or replace function public.name_from_email(address text)
returns text language sql immutable as $$
  select coalesce(
    nullif(
      initcap(
        trim(both ' ' from
          regexp_replace(
            regexp_replace(split_part(coalesce(address, ''), '@', 1), '[0-9]{4,}', '', 'g'),
            '[._+\-]+', ' ', 'g'
          )
        )
      ),
      ''
    ),
    'Organiser'
  )
$$;

create or replace function public.initials_from_name(full_name text)
returns text language sql immutable as $$
  select coalesce(
    nullif(
      upper(
        left(
          (select string_agg(left(word, 1), '' order by position)
             from (select word, position
                     from regexp_split_to_table(coalesce(full_name, ''), '\s+') with ordinality as t(word, position)
                    where word <> ''
                    limit 2) words),
          2
        )
      ),
      ''
    ),
    '??'
  )
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare display_name text;
begin
  display_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    public.name_from_email(new.email)
  );
  insert into public.profiles (id, name, email, initials, timezone)
  values (
    new.id,
    left(display_name, 80),
    coalesce(new.email, ''),
    public.initials_from_name(display_name),
    'Europe/London'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Existing profiles catch up: only those that still look like an email local part, so a chosen name is never
-- overwritten by a guess.
update public.profiles
   set name = public.name_from_email(email),
       initials = public.initials_from_name(public.name_from_email(email))
 where name = split_part(email, '@', 1)
    or name ~ '^[a-z0-9._+-]+$';
