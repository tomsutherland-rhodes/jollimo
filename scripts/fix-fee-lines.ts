// One-off repair for fee lines stamped before the fee was converted (the live-rate commit,
// 89f19fe, landed 5 October; two CNY events were created on the 1st and the 4th, so their fee
// line was written as a bare 50 and has been read as ¥50 ever since).
//
// The charge itself was always right: fees.amount is 50 SGD and status is charged. This corrects
// the budget line so the event's own budget and report add up, and names the line after the
// currency the fee is actually charged in.
//
// Prints the plan, applies it, then reads back what landed.
import { readFileSync } from "node:fs";
for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
  if (!m) continue;
  process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
import { getStore } from "@/lib/store";
import { convertFee } from "@/lib/rates";
import { CURRENCY_SYMBOL, FEE_FLAT_SGD } from "@/lib/knowledge";

const NAME = `Jollimo event fee (S$${FEE_FLAT_SGD})`;

async function main() {
  const store = await getStore();
  const lines = await store.list("money_lines", { isFee: true });

  const plan: { id: string; event: string; patch: Record<string, unknown>; before: string; after: string }[] = [];

  for (const l of lines) {
    const e = await store.get("events", l.eventId);
    if (!e) continue;
    const fee = await store.findOne("fees", { eventId: e.id });
    const charged = fee?.status === "charged";
    const converted = e.comped ? 0 : e.currency === "SGD" ? FEE_FLAT_SGD : await convertFee(FEE_FLAT_SGD, e.currency);
    const title = e.comped ? `${NAME}, waived` : NAME;
    const sym = CURRENCY_SYMBOL[e.currency];

    const patch: Record<string, unknown> = {};
    if (l.title !== title) patch.title = title;
    if (l.budget !== converted) patch.budget = converted;
    if (l.promised !== converted) patch.promised = converted;
    const spent = charged ? converted : 0;
    if (l.spent !== spent) patch.spent = spent;

    if (Object.keys(patch).length) {
      plan.push({
        id: l.id,
        event: e.name,
        patch,
        before: `"${l.title}" budget ${sym}${l.budget} promised ${sym}${l.promised} spent ${sym}${l.spent}`,
        after: `budget ${sym}${converted} promised ${sym}${converted} spent ${sym}${spent}${charged ? " (charged)" : " (not charged)"} title "${title}"`,
      });
    }
  }

  if (plan.length === 0) {
    console.log("nothing to correct: every fee line already matches the charge.");
    return;
  }

  console.log(`correcting ${plan.length} fee line${plan.length === 1 ? "" : "s"}\n`);
  for (const p of plan) {
    await store.update("money_lines", p.id, p.patch);
    console.log(`  ${p.event}`);
    console.log(`     was: ${p.before}`);
    console.log(`     now: ${p.after}`);
  }

  console.log("\nread back from the database:");
  for (const l of await store.list("money_lines", { isFee: true })) {
    const e = await store.get("events", l.eventId);
    const sym = e ? CURRENCY_SYMBOL[e.currency] : "?";
    console.log(`  ${(e?.currency ?? "?").padEnd(3)} ${sym}${String(l.budget).padEnd(6)} spent ${sym}${String(l.spent).padEnd(6)} "${l.title}"  ${e?.name ?? ""}`);
  }
}

main();
