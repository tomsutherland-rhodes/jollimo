#!/usr/bin/env node
/**
 * Execute the production SQL against PGlite with a tiny auth stub.
 * This validates Postgres syntax, triggers, ownership transfer and the 10-member cap.
 * It is not a substitute for a live Supabase integration test.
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

const owner = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const db = new PGlite({ extensions: { pgcrypto } });

await db.exec(`
create schema if not exists auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create or replace function auth.uid() returns uuid language sql stable as $$ select '${owner}'::uuid $$;
`);
await db.exec(sql);
await db.query("insert into auth.users (id,email,raw_user_meta_data) values ($1,'maya@test.com','{}'), ($2,'kai@test.com','{}')", [owner, other]);

const eventResult = await db.query("insert into events (owner_id,title,start_date,date_mode) values ($1,'Test event','2026-11-01','single') returning id", [owner]);
const eventId = eventResult.rows[0].id;
const roles = await db.query("select name,is_owner from roles where event_id=$1 order by is_owner desc", [eventId]);
if (roles.rows.length !== 4 || !roles.rows[0].is_owner) throw new Error("Default role bootstrap failed.");

const ownerRole = await db.query("select id from roles where event_id=$1 and is_owner", [eventId]);
const coRole = await db.query("select id from roles where event_id=$1 and name='Co-organiser'", [eventId]);
const target = await db.query("insert into event_members (event_id,profile_id,primary_role_id) values ($1,$2,$3) returning id", [eventId, other, coRole.rows[0].id]);
await db.query("insert into member_roles (member_id,role_id) values ($1,$2)", [target.rows[0].id, coRole.rows[0].id]);

await db.query("select transfer_event_ownership($1,$2)", [eventId, target.rows[0].id]);
const event = await db.query("select owner_id from events where id=$1", [eventId]);
if (event.rows[0].owner_id !== other) throw new Error("Ownership transfer failed.");

let ownerProtected = false;
try {
  await db.query("delete from roles where id=$1", [ownerRole.rows[0].id]);
} catch (error) {
  ownerProtected = /Owner role cannot be deleted/.test(error.message);
}
if (!ownerProtected) throw new Error("Owner role deletion was not blocked.");

let capBlocked = false;
for (let i = 0; i < 9; i += 1) {
  try {
    const user = await db.query("insert into auth.users (id,email,raw_user_meta_data) values (gen_random_uuid(),$1,'{}') returning id", [`member${i}@test.com`]);
    const member = await db.query("insert into event_members (event_id,profile_id,primary_role_id) values ($1,$2,$3) returning id", [eventId, user.rows[0].id, coRole.rows[0].id]);
    await db.query("insert into member_roles (member_id,role_id) values ($1,$2)", [member.rows[0].id, coRole.rows[0].id]);
  } catch (error) {
    capBlocked = /at most 10/.test(error.message);
  }
}
const count = await db.query("select count(*)::int n from event_members where event_id=$1", [eventId]);
if (!capBlocked || count.rows[0].n !== 10) throw new Error("The 10-member cap failed.");

console.log("Schema OK · 4 default roles · ownership transfer · owner protection · 10-member cap");
