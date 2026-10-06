// How many jobs does Jollimo know about? By event type, by role and by stage, plus a check of the
// job families a committee always ends up doing — the ones with no step at all are the gaps.
//
//   npm run jobs:census          the numbers and the gaps
//   npm run jobs:census -- --all also every distinct job, by role

import { EVENT_TYPES, knowledgeFor, SEATS } from "@/lib/knowledge";
import { BASE_STEPS } from "@/lib/knowledge/base";

// Families that must be covered somewhere, with the words that would show they are.
const FAMILIES: [string, string[]][] = [
  ["tickets, as an operation", ["ticket type", "on sale", "refund", "comp", "scan", "door"]],
  ["the venue", ["venue", "hire", "contract", "cancellation", "deposit"]],
  ["licences and permissions", ["permit", "licence", "insurance", "alcohol", "music", "noise"]],
  ["risk and first aid", ["risk", "first aid", "fire", "incident", "safeguard", "child"]],
  ["getting there", ["parking", "transport", "shuttle", "travel", "accommodation"]],
  ["power, sound and light", ["power", "generator", "sound", "light", "stage", "microphone"]],
  ["the place itself", ["toilet", "loos", "waste", "rubbish", "recycl", "clean", "litter"]],
  ["everyone can come", ["accessib", "wheelchair", "hearing", "quiet room", "dietary", "allerg"]],
  ["money in", ["price", "cash", "float", "takings", "reconcil", "donation", "raffle"]],
  ["money out", ["deposit", "invoice", "payment", "quote", "float"]],
  ["the committee", ["committee", "volunteer", "rota", "shift", "brief the helpers", "recruit"]],
  ["telling people", ["invitation", "poster", "remind", "social", "press", "photo"]],
  ["the day", ["set up", "running order", "door", "pack", "shut", "signage"]],
  ["afterwards", ["thank", "report", "survey", "what went wrong", "hand over", "next time"]],
];

const types = Object.keys(EVENT_TYPES) as (keyof typeof EVENT_TYPES)[];
const rows: { name: string; total: number; base: number; byStage: Record<string, number> }[] = [];
const titles = new Map<string, Set<string>>();
const seatTitles = new Map<string, Set<string>>();
const stageTitles = new Map<string, Set<string>>();

for (const key of types) {
  const k = knowledgeFor(key);
  const byStage: Record<string, number> = {};
  for (const s of k.steps) {
    byStage[s.stage] = (byStage[s.stage] ?? 0) + 1;
    if (!titles.has(s.title)) titles.set(s.title, new Set());
    titles.get(s.title)!.add(key);
    if (!seatTitles.has(s.seat)) seatTitles.set(s.seat, new Set());
    seatTitles.get(s.seat)!.add(s.title);
    if (!stageTitles.has(s.stage)) stageTitles.set(s.stage, new Set());
    stageTitles.get(s.stage)!.add(s.title);
  }
  rows.push({ name: k.name, total: k.steps.length, base: BASE_STEPS.length, byStage });
}

const totals = rows.map((r) => r.total).sort((a, b) => a - b);
const all = [...titles.keys()];

console.log("=== the shape of it ===");
console.log(`  event types                        ${types.length}`);
console.log(`  jobs every event gets              ${BASE_STEPS.length}`);
console.log(`  distinct jobs in the whole corpus  ${all.length}`);
console.log(`  jobs per event                     ${totals[0]} to ${totals[totals.length - 1]}, middle ${totals[Math.floor(totals.length / 2)]}`);
console.log(`  job slots across all types         ${totals.reduce((a, b) => a + b, 0)}`);
console.log(`  in every type / in only one        ${all.filter((t) => titles.get(t)!.size === types.length).length} / ${all.filter((t) => titles.get(t)!.size === 1).length}`);

console.log("\n=== jobs per event type ===");
for (const r of [...rows].sort((a, b) => b.total - a.total)) {
  const stages = Object.entries(r.byStage).map(([k, v]) => `${k} ${v}`).join(", ");
  console.log(`  ${r.name.padEnd(28)} ${String(r.total).padStart(3)}   ${stages}`);
}

console.log("\n=== distinct jobs per role, across the whole corpus ===");
for (const key of Object.keys(SEATS) as (keyof typeof SEATS)[]) {
  console.log(`  ${SEATS[key].name.padEnd(16)} ${String((seatTitles.get(key) ?? new Set()).size).padStart(3)}`);
}

console.log("\n=== distinct jobs per stage ===");
for (const [stage, set] of stageTitles) console.log(`  ${stage.padEnd(10)} ${set.size}`);
console.log(`  ${"(people on the day are in the running order, not here)".padEnd(10)}`);

console.log("\n=== job families, and whether anything covers them ===");
const lower = all.map((t) => t.toLowerCase());
for (const [family, words] of FAMILIES) {
  const hits = all.filter((t, i) => words.some((w) => lower[i].includes(w)));
  const mark = hits.length === 0 ? "  NO STEP" : `${String(hits.length).padStart(3)} steps`;
  console.log(`  ${mark}  ${family}`);
  if (hits.length === 0) continue;
  if (process.argv.includes("--all")) for (const h of hits) console.log(`           - ${h}`);
}

if (process.argv.includes("--all")) {
  console.log("\n=== every distinct job, by role ===");
  for (const key of Object.keys(SEATS) as (keyof typeof SEATS)[]) {
    const mine = [...(seatTitles.get(key) ?? [])].sort();
    console.log(`\n${SEATS[key].name} (${mine.length})`);
    for (const t of mine) console.log(`  - ${t}`);
  }
}
