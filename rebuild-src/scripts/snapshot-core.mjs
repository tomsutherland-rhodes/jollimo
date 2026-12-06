// Read-only export of the current room for local migration tests.
import { writeFileSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";

const door = "C:/Users/south/Documents/40 Tooling/4 Websites/Passage Reading/door";
const store = await import(pathToFileURL(`${door}/store.mjs`).href);
const get = async (path, fallback = []) => {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const result = await store.restCall(path);
      if (Array.isArray(result)) return result;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  console.error("snapshot failed:", path);
  return fallback;
};

const accounts = await get("/accounts?select=id,pen_name,role,active&limit=5000");
const sections = await get("/sections?select=id,name,teacher_id,created_at&limit=1000");
await new Promise((resolve) => setTimeout(resolve, 250));
const memberships = await get("/section_memberships?ended_at=is.null&select=section_id,account_id,started_at&limit=5000");
const votes = await get("/votes?select=id,note_id,voter_id,value,reason,restatement,q,created_at&limit=10000");
const lifts = await get("/lifts?select=note_id,account_id,reason,created_at&limit=5000");
const traces = await get("/traces?select=id,source_note_id,relation,target_book,target_unit,evidence,account_id,status,created_at&limit=5000");
const flags = await get("/flags?select=*&limit=2000");
const events = await get("/events?select=id,kind,account_id,unit,at,meta&order=at.desc&limit=5000");
const assignments = await get("/assignments?select=*&limit=2000");

mkdirSync(".data", { recursive: true });
const out = { generatedAt: new Date().toISOString(), accounts, sections, memberships, votes, lifts, traces, flags, events, assignments };
writeFileSync(".data/snapshot-core.json", JSON.stringify(out, null, 2), "utf8");
console.log(JSON.stringify({ accounts: accounts.length, sections: sections.length, memberships: memberships.length, votes: votes.length, lifts: lifts.length, traces: traces.length, flags: flags.length, events: events.length, assignments: assignments.length }));
