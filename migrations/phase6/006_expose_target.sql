-- Phase 6 target access for the server-side service role and PostgREST.
--
-- The app talks to Supabase through PostgREST with the service key. The target
-- schemas need explicit grants and must be listed in PostgREST's exposed schema
-- set before the adapter can read or write them. Keep anon/authenticated out of
-- these schemas; the server is the only client.
--
-- Apply only to the production target/sidecar database. Do not run this against
-- the isolated shadow database: the ALTER ROLE setting is cluster-wide.
begin;

grant usage on schema catalog, reading, learning, assessment to service_role;

grant select, insert, update, delete on all tables in schema catalog, reading, learning, assessment to service_role;
grant usage, select on all sequences in schema catalog, reading, learning, assessment to service_role;

alter default privileges for role postgres in schema catalog
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema reading
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema learning
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema assessment
  grant select, insert, update, delete on tables to service_role;

alter role authenticator set pgrst.db_schemas = 'public, graphql_public, door, catalog, reading, learning, assessment';

notify pgrst, 'reload config';
notify pgrst, 'reload schema';

commit;
