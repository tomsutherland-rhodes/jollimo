-- Reset a project to a clean `public` schema.
--
-- WHY THIS EXISTS: `schema.sql` is single-shot. Postgres has no `create type if not exists`, and the baseline
-- creates types, tables, indexes, triggers and policies without guards, so applying it twice fails on the first
-- type with `42710: type "date_mode" already exists`. That is a correct error, not a flaky one — it means the
-- schema was applied (or half-applied) already.
--
-- So re-applying is always two steps: this file, then `schema.sql` once.
--
-- ONLY RUN THIS ON A PROJECT WHOSE `public` SCHEMA YOU ARE WILLING TO LOSE. It drops every table, type,
-- function, policy and trigger in `public`. On a fresh project that is exactly the half-applied baseline and
-- nothing else. On a project with data in it, that is the data.

drop schema public cascade;
create schema public;

-- The grants Supabase gives a new project's `public` schema. Recreating the schema drops them, so they are put
-- back here: without usage+create on the schema, PostgREST cannot see any table and every request is a 404.
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on schema public to postgres;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
