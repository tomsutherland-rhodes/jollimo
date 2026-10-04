import type { Currency, EventTypeKey, FeeTier } from "@/lib/types";
import { BASE_BUDGET, BASE_QUANTITIES, BASE_RUNNING_ORDER, BASE_STEPS, BASE_WRONG } from "./base";
import { EVENT_TYPES } from "./events";
import type { EventTypeKnowledge } from "./types";

export { SEATS, seatName } from "./seats";
export { EVENT_TYPES, EVENT_TYPE_LIST } from "./events";
export type * from "./types";

// Everything Jollimo knows about one kind of event, base and specific together.
export function knowledgeFor(type: EventTypeKey): EventTypeKnowledge {
  const t = EVENT_TYPES[type];
  return {
    ...t,
    steps: [...BASE_STEPS, ...t.steps],
    budget: [...BASE_BUDGET, ...t.budget],
    quantities: [...BASE_QUANTITIES, ...t.quantities],
    wrong: [...BASE_WRONG, ...t.wrong],
    runningOrder: [...BASE_RUNNING_ORDER, ...t.runningOrder],
  };
}

// Budget templates are written in Singapore dollar sized numbers. This turns them into Joe's currency.
export const CURRENCY_FACTOR: Record<Currency, number> = {
  SGD: 1,
  USD: 0.75,
  AUD: 1.1,
  GBP: 0.6,
  EUR: 0.7,
  CNY: 5.3,
  ZAR: 13,
};

export const CURRENCY_SYMBOL: Record<Currency, string> = {
  SGD: "S$",
  USD: "$",
  AUD: "A$",
  GBP: "£",
  EUR: "€",
  CNY: "¥",
  ZAR: "R",
};

// The fee. One amount per event, charged in Singapore dollars, set by how many people are coming.
// The tier is decided once, when the event is stamped, and never moves. Changing the headcount
// later redoes the shopping list but leaves the fee alone.
export interface FeeTierCopy {
  tier: FeeTier;
  name: string; // "Medium"
  upTo: number | null; // people. null means no ceiling
  blurb: string; // "up to 100 people"
  amountSGD: number; // what Stripe charges
}

export const FEE_TIERS: readonly FeeTierCopy[] = [
  { tier: "small", name: "Small", upTo: 30, blurb: "up to 30 people", amountSGD: 29 },
  { tier: "medium", name: "Medium", upTo: 100, blurb: "up to 100 people", amountSGD: 79 },
  { tier: "large", name: "Large", upTo: null, blurb: "over 100 people", amountSGD: 149 },
];

/** The tier a headcount falls into. Smallest tier that fits wins. */
export function tierFor(headcount: number): FeeTier {
  const n = Math.max(1, Math.round(headcount) || 1);
  for (const t of FEE_TIERS) {
    if (t.upTo === null || n <= t.upTo) return t.tier;
  }
  return "large";
}

export function tierCopy(tier: FeeTier): FeeTierCopy {
  return FEE_TIERS.find((t) => t.tier === tier) ?? FEE_TIERS[0];
}

/** What this headcount costs, and what to call it. */
export function feeFor(headcount: number): FeeTierCopy {
  return tierCopy(tierFor(headcount));
}

/** What this tier costs in Singapore dollars. */
export function feeAmountSgd(tier: FeeTier): number {
  return tierCopy(tier).amountSGD;
}

/** "S$29, S$79, S$149" — every price, for the copy that has to name them all. */
export const FEE_LIST_SGD = FEE_TIERS.map((t) => `S$${t.amountSGD}`).join(", ");

/** "Medium, up to 100 people, S$79" — the one line that says what this event costs. */
export function feeLabel(tier: FeeTier): string {
  const t = tierCopy(tier);
  return `${t.name}, ${t.blurb}, S$${t.amountSGD}`;
}

export function roundMoney(n: number): number {
  if (n >= 1000) return Math.round(n / 50) * 50;
  if (n >= 100) return Math.round(n / 10) * 10;
  return Math.round(n);
}
