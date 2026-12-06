// Read-only local snapshot for the rebuild. No UPDATE, INSERT or DELETE is issued.
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const door = "C:/Users/south/Documents/40 Tooling/4 Websites/Passage Reading/door";
const store = await import(pathToFileURL(`${door}/store.mjs`).href);
const notes = await store.restCall("/notes?deleted_at=is.null&shared=is.true&select=id,account_id,unit,from_word,to_word,quote,body,tag,created_at,parent_id,thread_id,held_at&order=created_at.desc&limit=5000");
const ids = [...new Set(notes.map((note) => note.account_id))];
const accounts = ids.length
  ? await store.restCall(`/accounts?id=in.(${ids.join(",")})&select=id,pen_name,role&limit=2000`)
  : [];
const people = Object.fromEntries(accounts.map((account) => [account.id, { penName: account.pen_name || "a reader", role: account.role }]));
writeFileSync("src/data/notes.local.json", JSON.stringify({ generatedAt: new Date().toISOString(), people, notes }, null, 2), "utf8");
console.log(JSON.stringify({ notes: notes.length, people: accounts.length }));
