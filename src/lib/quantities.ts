import type { Event, ShoppingLine } from "@/lib/types";
import type { QuantityRule } from "@/lib/knowledge";
import { newId, now } from "@/lib/store";

// The sums Joe cannot do. From headcount and weather to kilos and cans, with a margin.

export function quantityFor(rule: QuantityRule, headcount: number, hot: boolean): number {
  let q = rule.perHead * headcount;
  if (hot && rule.hotFactor) q *= rule.hotFactor;
  q *= 1 + rule.margin;
  if (rule.minimum && q < rule.minimum) q = rule.minimum;
  return roundQuantity(q, rule.unit);
}

function roundQuantity(q: number, unit: string): number {
  if (unit === "kg" || unit === "litres") return Math.ceil(q * 2) / 2;
  return Math.ceil(q);
}

export function shoppingFromRules(event: Event, rules: QuantityRule[], headcount = event.headcount): ShoppingLine[] {
  const t = now();
  return rules.map((r) => ({
    id: newId(),
    eventId: event.id,
    seatKey: r.seat,
    item: r.item,
    quantity: quantityFor(r, headcount, event.hotWeather),
    unit: r.unit,
    source: "rule",
    bought: false,
    isSpare: r.isSpare ?? false,
    createdAt: t,
  }));
}
