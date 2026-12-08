// One-time quarantine for legacy forged claim verdicts.
// Dry-run by default. `--apply` retags foreign rows so they no longer count as verdicts.
// This does not delete reader data and does not bypass teacher arbitration.
import * as store from "../lib/store.mjs";

const enc = encodeURIComponent;
const apply = process.argv.includes("--apply");
const rows = [];
for (let offset = 0; ; offset += 1000) {
  const page = await store.restCall(
    `/notes?tag=like.claim-verdict%3A%25&deleted_at=is.null&select=id,account_id,tag,unit,created_at&order=created_at.asc&limit=1000&offset=${offset}`,
  ).catch(() => []);
  rows.push(...page);
  if (page.length < 1000) break;
}
const sections = new Map();
let foreign = 0;

for (const row of rows) {
  const sectionId = String(row.tag).split(":")[1] || "";
  if (!sections.has(sectionId)) {
    const found = await store.restCall(`/sections?id=eq.${enc(sectionId)}&select=teacher_id&limit=1`).catch(() => []);
    sections.set(sectionId, found[0]?.teacher_id || null);
  }
  const teacherId = sections.get(sectionId);
  if (!teacherId || row.account_id === teacherId) continue;
  foreign += 1;
  console.log(`${row.id}  section=${sectionId}  author=${row.account_id}  created=${row.created_at}`);
  if (apply) {
    await store.restCall(`/notes?id=eq.${enc(row.id)}`, {
      method: "PATCH",
      body: { tag: String(row.tag).replace(/^claim-verdict:/, "claim-verdict-quarantine:") },
    });
  }
}

console.log(`${foreign} foreign verdict row${foreign === 1 ? "" : "s"} found; ${apply ? "quarantined" : "dry-run only"}.`);
