-- A READABLE ADDRESS FOR EVERY PLAN.
--
-- Events were addressed by uuid: /e/29124c4e-0591-40e9-940e-7aa6b248bf29. That is fine for a machine and
-- useless for a person pasting an address into a group chat.
--
-- Three rules make a slug a feature rather than a liability:
--
--   1. It is assigned once, from the title, and never moves by itself. Renaming a plan must not silently break
--      a link somebody sent yesterday.
--   2. Collisions get a suffix (-2, -3) rather than an error: two plans called Christmas is an ordinary fact.
--   3. The uuid keeps working. Every link already in an inbox resolves, forever, because the app looks up an id
--      first and only then a slug.
--
-- Uniqueness is global rather than per-account: these addresses are pasted between people, so the address is
-- the address.

alter table public.events add column if not exists slug text;

/** "Mum's 70th!" -> "mum-s-70th" -> "mum-s-70th". Accents dropped, everything else collapsed to hyphens. */
create or replace function public.slugify(value text)
returns text language sql immutable as $$
  select trim(both '-' from
    regexp_replace(
      regexp_replace(
        lower(translate(coalesce(value, ''), 'áàâäãåéèêëíìîïóòôöõúùûüñç', 'aaaaaaeeeeiiiiooooouuuunc')),
        '[^a-z0-9]+', '-', 'g'),
      '-+', '-', 'g')
  )
$$;

/**
 * Give an event the first free slug derived from its title. Called on insert, and used to backfill.
 * Returns the slug it settled on.
 */
create or replace function public.assign_event_slug(p_event uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  base text;
  candidate text;
  suffix integer := 1;
begin
  select public.slugify(title) into base from public.events where id = p_event;
  if base is null or base = '' then
    base := 'plan';
  end if;
  base := left(base, 60);
  candidate := base;

  while exists (select 1 from public.events where slug = candidate and id <> p_event) loop
    suffix := suffix + 1;
    candidate := left(base, 55) || '-' || suffix;
  end loop;

  update public.events set slug = candidate where id = p_event;
  return candidate;
end;
$$;

-- New events name themselves.
create or replace function public.events_assign_slug()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.slug is null or new.slug = '' then
    perform public.assign_event_slug(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists events_name_itself on public.events;
create trigger events_name_itself after insert on public.events
for each row execute function public.events_assign_slug();

-- Existing events catch up.
do $$
declare row_record record;
begin
  for row_record in select id from public.events where slug is null or slug = '' loop
    perform public.assign_event_slug(row_record.id);
  end loop;
end $$;

create unique index if not exists events_slug_idx on public.events (slug) where slug is not null;

-- Nobody may set a slug that is not a slug.
alter table public.events drop constraint if exists events_slug_shape;
alter table public.events add constraint events_slug_shape
  check (slug is null or (slug = public.slugify(slug) and char_length(slug) between 1 and 60));
