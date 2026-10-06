import type { Currency, MoneyLine } from "@/lib/types";
import { CURRENCY_SYMBOL } from "@/lib/knowledge";

// What the money adds up to, and one plain sentence about whether that is fine.

export interface Totals {
  budgetOut: number;
  budgetIn: number;
  spent: number;
  promisedOut: number; // committed but not yet paid
  owedToUs: number; // promised in, not yet received
  received: number;
  stillToPay: number; // budget out not yet spent or promised
  netPlanned: number; // budget in minus budget out
  netSoFar: number; // received minus spent
  netExpected: number; // received + owedToUs minus spent minus promisedOut
}

export function totals(lines: MoneyLine[]): Totals {
  const out = lines.filter((l) => l.direction === "out");
  const inn = lines.filter((l) => l.direction === "in");
  const sum = (xs: MoneyLine[], f: (l: MoneyLine) => number) => xs.reduce((a, l) => a + (Number(f(l)) || 0), 0);
  const budgetOut = sum(out, (l) => l.budget);
  const budgetIn = sum(inn, (l) => l.budget);
  const spent = sum(out, (l) => l.spent);
  const promisedOut = sum(out.filter((l) => !l.isFee), (l) => Math.max(0, l.promised - l.spent)); // the fee is ours, not a supplier's
  const received = sum(inn, (l) => l.received);
  const owedToUs = sum(inn, (l) => Math.max(0, l.promised - l.received));
  const stillToPay = Math.max(0, budgetOut - spent - promisedOut);
  return {
    budgetOut,
    budgetIn,
    spent,
    promisedOut,
    owedToUs,
    received,
    stillToPay,
    netPlanned: budgetIn - budgetOut,
    netSoFar: received - spent,
    netExpected: received + owedToUs - spent - promisedOut,
  };
}

export function fmt(amount: number, currency: Currency): string {
  const n = Number(amount) || 0;
  const s = CURRENCY_SYMBOL[currency];
  const abs = Math.abs(n);
  const body = abs >= 1000 ? abs.toLocaleString("en-GB", { maximumFractionDigits: 0 }) : abs.toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return (n < 0 ? "−" : "") + s + body;
}

// Jollimo reads the numbers.
export function verdict(t: Totals, currency: Currency, isOver: boolean, target: number | null = null): string[] {
  const lines: string[] = [];
  if (t.budgetIn === 0) {
    // Past tense once it is over. A finished event whose report opens with "The plan is to spend"
    // reads as though nothing has happened yet, on the one page where the numbers are the point.
    // The line below this one already says what went out and what came in.
    lines.push(isOver
      ? "This event came out of your own pocket."
      : `This event is paid for out of your pocket. The plan is to spend ${fmt(t.budgetOut, currency)}.`);
  } else if (isOver) {
    lines.push(`The plan was ${fmt(t.budgetIn, currency)} in and ${fmt(t.budgetOut, currency)} out.`);
  } else {
    if (t.netPlanned >= 0) lines.push(`The plan is to bring in ${fmt(t.budgetIn, currency)} and spend ${fmt(t.budgetOut, currency)}, which leaves ${fmt(t.netPlanned, currency)} over.`);
    else lines.push(`The plan is to bring in ${fmt(t.budgetIn, currency)} and spend ${fmt(t.budgetOut, currency)}, which is ${fmt(-t.netPlanned, currency)} short. Someone is covering that.`);
  }

  if (!isOver) {
    lines.push(`So far ${fmt(t.spent, currency)} has gone out and ${fmt(t.received, currency)} has come in.`);
    if (t.promisedOut > 0) lines.push(`Another ${fmt(t.promisedOut, currency)} is agreed with suppliers and not yet paid.`);
    if (t.owedToUs > 0) lines.push(`${fmt(t.owedToUs, currency)} is promised to you and not yet in. Chase it before the day, not after.`);
    if (t.stillToPay > 0) lines.push(`That leaves about ${fmt(t.stillToPay, currency)} of the budget still to spend.`);
    if (target && t.budgetIn > 0) {
      const expected = t.netExpected;
      lines.push(`The target is ${fmt(target, currency)}. On the current plan the event clears about ${fmt(Math.max(0, t.netPlanned), currency)}, and so far it is at ${fmt(Math.max(0, expected), currency)}.`);
    }
    const overBudget = t.spent + t.promisedOut - t.budgetOut;
    if (overBudget > 0) lines.push(`You are ${fmt(overBudget, currency)} over what you planned to spend. Not a disaster, but decide now what gives.`);
  } else {
    lines.push(`In the end ${fmt(t.spent, currency)} went out and ${fmt(t.received, currency)} came in.`);
    if (t.owedToUs > 0) lines.push(`${fmt(t.owedToUs, currency)} is still owed to you. The report is not finished until it is in or written off.`);
    if (t.promisedOut > 0) lines.push(`${fmt(t.promisedOut, currency)} is still owed to suppliers. Pay it, then this line disappears.`);
    if (target && t.budgetIn > 0) {
      const raised = t.netExpected;
      if (raised >= target) lines.push(`The target was ${fmt(target, currency)} and you raised ${fmt(raised, currency)}. Target met.`);
      else lines.push(`The target was ${fmt(target, currency)} and you raised ${fmt(Math.max(0, raised), currency)}, which is ${fmt(target - Math.max(0, raised), currency)} short. Say so plainly. People respect an honest number.`);
    }
    if (t.budgetIn === 0) {
      const diff = t.budgetOut - t.spent;
      if (diff >= 0) lines.push(`You came in ${fmt(diff, currency)} under budget.`);
      else lines.push(`You went ${fmt(-diff, currency)} over budget.`);
    } else if (t.netExpected >= 0) {
      lines.push(`Once everything owed is settled the event made ${fmt(t.netExpected, currency)}. That is the number to tell people.`);
    } else {
      lines.push(`Once everything owed is settled the event cost ${fmt(-t.netExpected, currency)} more than it brought in.`);
    }
  }
  return lines;
}
