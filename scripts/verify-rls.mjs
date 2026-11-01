#!/usr/bin/env node
/**
 * Exercise the production RLS policies in PGlite with Supabase-style JWT claims.
 * This is a local policy test, not a live Supabase integration test.
 */
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
let sql = readFileSync(join(here, "..", "supabase", "schema.sql"), "utf8");
// The schema is executed as written, including its ``create extension pgcrypto``: PGlite ships that
// extension as a contrib module, so it is loaded rather than the statement being deleted.
// (Deleting it was fragile anyway - the literal ``;\n`` never matched a CRLF checkout, which is why
// this suite failed on Windows and passed on macOS.)
sql = sql.replace(/-- Realtime:[\s\S]*$/m, "");

const ids = {
  owner: "11111111-1111-4111-8111-111111111111",
  co: "22222222-2222-4222-8222-222222222222",
  contributor: "33333333-3333-4333-8333-333333333333",
  viewer: "44444444-4444-4444-8444-444444444444",
  stranger: "55555555-5555-4555-8555-555555555555",
};

const db = new PGlite({ extensions: { pgcrypto } });
const stubs = `
create schema if not exists auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role authenticated;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
`;

function check(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`ok — ${message}`);
}

function isRlsError(error) {
  return /row-level security|violates row-level security|permission denied/i.test(error?.message ?? "");
}

try {
  await db.exec(stubs);
  await db.exec(sql);
  await db.exec(`
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant usage, select on all sequences in schema public to authenticated;
    grant execute on all functions in schema public to authenticated;
  `);
  for (const [key, id] of Object.entries(ids)) {
    await db.query("insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,'{}')", [id, `${key}@test.com`]);
  }

  const event = await db.query("insert into events (owner_id,title,start_date,date_mode) values ($1,'Private plan','2026-11-01','single') returning id", [ids.owner]);
  const eventId = event.rows[0].id;
  const roles = await db.query("select name,id from roles where event_id=$1", [eventId]);
  const role = Object.fromEntries(roles.rows.map((row) => [row.name, row.id]));
  for (const [key, roleName] of [["co", "Co-organiser"], ["contributor", "Contributor"], ["viewer", "Viewer"]]) {
    const member = await db.query("insert into event_members (event_id,profile_id,primary_role_id) values ($1,$2,$3) returning id", [eventId, ids[key], role[roleName]]);
    await db.query("insert into member_roles (member_id,role_id) values ($1,$2)", [member.rows[0].id, role[roleName]]);
  }
  const contributorMember = await db.query("select id from event_members where event_id=$1 and profile_id=$2", [eventId, ids.contributor]);
  const task = await db.query("insert into responsibilities (event_id,title,assignee_member_id,status,created_by) values ($1,'Carry the thing',$2,'open',$3) returning id", [eventId, contributorMember.rows[0].id, ids.owner]);
  const taskId = task.rows[0].id;

  await db.exec("set role authenticated");
  const as = async (id) => db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  const countEvents = async () => (await db.query("select count(*)::int n from events")).rows[0].n;

  await as(ids.owner);
  check(await countEvents() === 1, "owner reads the event");
  const ownerUpdate = await db.query("update events set title='Owner edit' where id=$1 returning id", [eventId]);
  check(ownerUpdate.rows.length === 1, "owner can edit the event");
  const invite = await db.query("insert into invitations (event_id,email,role_id,token_hash,invited_by) values ($1,'friend@test.com',$2,'hash1',$3) returning id", [eventId, role.Viewer, ids.owner]);
  check(invite.rows.length === 1, "owner can create an invitation");

  await as(ids.co);
  check(await countEvents() === 1, "co-organiser reads the event");
  const coUpdate = await db.query("update events set title='Co edit' where id=$1 returning id", [eventId]);
  check(coUpdate.rows.length === 1, "co-organiser can edit the event");
  let coRoleBlocked = false;
  try {
    await db.query("insert into roles (event_id,name,color) values ($1,'Sneaky role','#4F5F32')", [eventId]);
  } catch (error) { coRoleBlocked = isRlsError(error); }
  check(coRoleBlocked, "co-organiser cannot create roles without manage_roles");

  await as(ids.viewer);
  check(await countEvents() === 1, "viewer reads the event");
  const viewerUpdate = await db.query("update events set title='Nope' where id=$1 returning id", [eventId]);
  check(viewerUpdate.rows.length === 0, "viewer cannot edit the event");
  let viewerInviteBlocked = false;
  try {
    await db.query("insert into invitations (event_id,email,role_id,token_hash,invited_by) values ($1,'x@test.com',$2,'hash2',$3)", [eventId, role.Viewer, ids.viewer]);
  } catch (error) { viewerInviteBlocked = isRlsError(error); }
  check(viewerInviteBlocked, "viewer cannot invite");

  await as(ids.contributor);
  const ownUpdate = await db.query("update responsibilities set status='done' where id=$1 returning id", [taskId]);
  check(ownUpdate.rows.length === 1, "contributor can update their own responsibility");
  let contributorInviteBlocked = false;
  try {
    await db.query("insert into invitations (event_id,email,role_id,token_hash,invited_by) values ($1,'y@test.com',$2,'hash3',$3)", [eventId, role.Viewer, ids.contributor]);
  } catch (error) { contributorInviteBlocked = isRlsError(error); }
  check(contributorInviteBlocked, "contributor cannot invite");

  await as(ids.stranger);
  check(await countEvents() === 0, "a stranger sees no events");

  console.log("RLS OK · tenant isolation · capability checks · invitation guard");
} catch (error) {
  console.error("RLS TEST FAILED:", error.message);
  process.exit(1);
}
