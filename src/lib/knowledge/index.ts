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

// The fee. One amount per event, charged in Singapore dollars.
  export const FEE_FLAT_SGD = 50;
  
  /** Every event is the same price now, whatever the headcount. */
  export function tierFor(_headcount: number): FeeTier {
    return "small";
  }

export function roundMoney(n: number): number {
  if (n >= 1000) return Math.round(n / 50) * 50;
  if (n >= 100) return Math.round(n / 10) * 10;
  return Math.round(n);
}
