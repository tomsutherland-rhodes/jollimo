// MONEY, WHICH IS ONLY EVER PENCE.
//
// Floating point cannot hold £12.30: 0.1 + 0.2 is not 0.3, and a budget that sums its lines in floats eventually shows
// a total that is a penny out and then nobody trusts any of it. Everything is stored and summed as integer pence, and
// only becomes a string at the edge.

import type { Cost, EventMember, Settlement } from "./types";

/** "£12.30", "12.30", "12.3", "12" → 1230. Returns null for anything that is not money. */
export function parseMoney(input: string): number | null {
  const cleaned = input.replace(/[£,\s]/g, "").trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  const pence = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(pence) ? pence : null;
}

/** 1230 → "£12.30". Whole pounds lose the decimals: "£40", not "£40.00". */
export function formatMoney(pence: number): string {
  const sign = pence < 0 ? "−" : "";
  const value = Math.abs(Math.round(pence));
  const pounds = Math.floor(value / 100);
  const rest = value % 100;
  const body = rest === 0
    ? pounds.toLocaleString("en-GB")
    : `${pounds.toLocaleString("en-GB")}.${String(rest).padStart(2, "0")}`;
  return `${sign}£${body}`;
}

export interface BudgetSummary {
  committed: number;
  paid: number;
  left: number;
  planned: number;
  perHead: number;
  headcount: number;
  byCategory: { category: string; committed: number; paid: number }[];
}

/** What the budget comes to, for the people on the plan. */
export function summariseBudget(costs: Cost[], headcount: number): BudgetSummary {
  const active = costs.filter((cost) => cost.amountPence > 0 || cost.status === "paid");
  const committed = active.reduce((sum, cost) => sum + cost.amountPence, 0);
  const paid = active.filter((cost) => cost.status === "paid").reduce((sum, cost) => sum + cost.amountPence, 0);
  const byCategory = new Map<string, { committed: number; paid: number }>();
  for (const cost of active) {
    const entry = byCategory.get(cost.category) ?? { committed: 0, paid: 0 };
    entry.committed += cost.amountPence;
    if (cost.status === "paid") entry.paid += cost.amountPence;
    byCategory.set(cost.category, entry);
  }
  return {
    committed,
    paid,
    left: committed - paid,
    planned: committed - paid,
    perHead: headcount > 0 ? Math.round(committed / headcount) : 0,
    headcount,
    byCategory: [...byCategory.entries()].map(([category, totals]) => ({ category, ...totals })),
  };
}

/** Who a cost is for, resolved: the named participants, or everybody on the plan when none are named. */
export function participantsOf(cost: Cost, members: EventMember[]): string[] {
  return cost.shareMemberIds.length ? cost.shareMemberIds.filter((id) => members.some((member) => member.id === id)) : members.map((member) => member.id);
}

/**
 * One person's share of one cost, in pence.
 *
 * Division rarely lands on a penny: £4 divided by three is £1.33 each and a penny over. The remainder is given to the
 * earliest participants rather than dropped, so the shares of a cost always add up to the cost exactly. Members are
 * ordered by their id here so the answer does not flicker between renders.
 */
export function shareOf(cost: Cost, memberId: string, members: EventMember[]): number {
  const participants = participantsOf(cost, members);
  if (!participants.length || !participants.includes(memberId)) return 0;
  const ordered = [...participants].sort();
  const base = Math.floor(cost.amountPence / ordered.length);
  const remainder = cost.amountPence - base * ordered.length;
  return base + (ordered.indexOf(memberId) < remainder ? 1 : 0);
}

/** What one person owes for everything, paid or not. Their share of every line they are on. */
export function shareFor(costs: Cost[], memberId: string, members: EventMember[]): number {
  return costs.reduce((sum, cost) => sum + shareOf(cost, memberId, members), 0);
}

export interface Transfer {
  fromMemberId: string;
  toMemberId: string;
  amount: number;
}

/**
 * SETTLE-UP.
 *
 * Each cost records who actually paid it. Each organiser's fair share is the total divided by how many organisers there
 * are. The difference between what a person paid and what they owe is their balance: positive means the plan owes them,
 * negative means they owe the plan.
 *
 * Turning balances into transfers is the part that is easy to get subtly wrong. This does the standard greedy pass —
 * the largest debtor pays the largest creditor, repeatedly — which is not guaranteed to be the theoretical minimum
 * number of transfers, but it is guaranteed to settle every balance exactly, and it produces the sentences people
 * actually say: "Jon owes Elle £40."
 */
export function settleUp(
  costs: Cost[],
  members: EventMember[],
  settlements: Settlement[] = [],
): { balances: { memberId: string; balance: number }[]; transfers: Transfer[] } {
  if (members.length === 0) return { balances: [], transfers: [] };

  // What each person put in, and what each person is on the hook for. The two are calculated separately because they
  // are different questions: you can pay for a flight that is yours alone (net zero) or for a room everybody shares.
  const paid = new Map<string, number>();
  const owed = new Map<string, number>();
  for (const member of members) {
    paid.set(member.id, 0);
    owed.set(member.id, 0);
  }

  for (const cost of costs) {
    if (cost.status !== "paid" || !cost.paidByMemberId) continue;
    paid.set(cost.paidByMemberId, (paid.get(cost.paidByMemberId) ?? 0) + cost.amountPence);
    for (const participant of participantsOf(cost, members)) {
      owed.set(participant, (owed.get(participant) ?? 0) + shareOf(cost, participant, members));
    }
  }

  // Money that has already changed hands moves the balances: the payer's debt is discharged, the receiver's credit is
  // spent. This is what turns a calculation into a settlement.
  for (const settlement of settlements) {
    if (!paid.has(settlement.fromMemberId) || !paid.has(settlement.toMemberId)) continue;
    paid.set(settlement.fromMemberId, (paid.get(settlement.fromMemberId) ?? 0) + settlement.amountPence);
    paid.set(settlement.toMemberId, (paid.get(settlement.toMemberId) ?? 0) - settlement.amountPence);
  }

  const balances = members.map((member) => ({
    memberId: member.id,
    balance: (paid.get(member.id) ?? 0) - (owed.get(member.id) ?? 0),
  }));

  const debtors = balances.filter((entry) => entry.balance < 0).map((entry) => ({ ...entry })).sort((a, b) => a.balance - b.balance);
  const creditors = balances.filter((entry) => entry.balance > 0).map((entry) => ({ ...entry })).sort((a, b) => b.balance - a.balance);

  const transfers: Transfer[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const debtor = debtors[d];
    const creditor = creditors[c];
    const amount = Math.min(-debtor.balance, creditor.balance);
    if (amount > 0) {
      transfers.push({ fromMemberId: debtor.memberId, toMemberId: creditor.memberId, amount });
      debtor.balance += amount;
      creditor.balance -= amount;
    }
    if (debtor.balance === 0) d += 1;
    if (creditor.balance === 0) c += 1;
  }

  return { balances, transfers };
}
