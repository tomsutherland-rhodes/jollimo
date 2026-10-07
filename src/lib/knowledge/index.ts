import type { Currency, EventTypeKey } from "@/lib/types";
import { EVENT_TYPE_KEYS, STAGES } from "@/lib/types";
import {
  BASE_BUDGET,
  BASE_QUANTITIES,
  BASE_RUNNING_ORDER,
  BASE_STEPS,
  BASE_WRONG,
  CHILD_STEPS,
  FIRST_AID_STEPS,
  LICENSED_STEPS,
  OUTDOOR_STEPS,
  POWER_STEPS,
  TICKETED_STEPS,
} from "./base";
import { EVENT_TYPES } from "./events";
import type { EventTypeKnowledge, StepTemplate } from "./types";

export { SEATS, seatName, isCoreSeat, seatDescription } from "./seats";
export { EVENT_TYPES, EVENT_TYPE_LIST } from "./events";
export type * from "./types";

// Which kinds of event borrow which group of steps. One line each, so the whole of "who gets the
// toilets and who gets the noise curfew" can be read at once.
//
// Every one of these is a starting point and nothing else. Any of it can be renamed, moved to
// another role, rescheduled or left out on the event itself, and the catalogue offers the rest —
// including TICKETED_STEPS, which no kind of event borrows, because selling tickets is a decision a
// committee makes rather than a property of the event.
const BORROWED: Partial<Record<EventTypeKey, StepTemplate[]>> = {
  // Outdoors, with a crowd, and a field to leave as you found it.
  festival: [...OUTDOOR_STEPS, ...LICENSED_STEPS, ...POWER_STEPS, ...FIRST_AID_STEPS],
  market: [...OUTDOOR_STEPS, ...LICENSED_STEPS],
  funrun: [...OUTDOOR_STEPS, ...LICENSED_STEPS, ...FIRST_AID_STEPS],
  braai: [...OUTDOOR_STEPS],
  competition: [...OUTDOOR_STEPS, ...CHILD_STEPS, ...FIRST_AID_STEPS],
  openday: [...OUTDOOR_STEPS, ...CHILD_STEPS, ...FIRST_AID_STEPS],
  // Indoors, with a stage, a licensed bar and a microphone.
  show: [...LICENSED_STEPS, ...POWER_STEPS, ...FIRST_AID_STEPS],
  gala: [...LICENSED_STEPS, ...POWER_STEPS, ...FIRST_AID_STEPS],
  wedding: [...LICENSED_STEPS, ...POWER_STEPS],
  conference: [...POWER_STEPS, ...FIRST_AID_STEPS],
  corporate: [...POWER_STEPS],
  anniversary: [...POWER_STEPS],
  // Where there are children about.
  birthday: [...CHILD_STEPS],
  babyshower: [...CHILD_STEPS],
  retreat: [...CHILD_STEPS, ...FIRST_AID_STEPS],
  // A long day out, or something being raised.
  trip: [...FIRST_AID_STEPS],
  reunion: [...LICENSED_STEPS],
  fundraiser: [...LICENSED_STEPS],
};

// Everything Jollimo knows about one kind of event, base and specific together. Borrowed steps go in
// between, and the first step with a given title wins, so a kind of event that already says
// something in its own words does not also get the generic version of it.
//
// A trip stamps no what-goes-wrong list at all. That list is written for a venue with a crowd in it —
// the door, the wet weather, the speaker who does not turn up — and a trip is not that. Its risks are
// its own, and the committee writes them. This is the one kind of event with an empty list, so it is
// a line here rather than a flag on one entry; promote it if a second kind wants the same.
export function knowledgeFor(type: EventTypeKey): EventTypeKnowledge {
  const t = EVENT_TYPES[type];
  const seen = new Set<string>();
  return {
    ...t,
    steps: [...BASE_STEPS, ...(BORROWED[type] ?? []), ...t.steps].filter((s) =>
      seen.has(s.title) ? false : (seen.add(s.title), true),
    ),
    budget: [...BASE_BUDGET, ...t.budget],
    quantities: [...BASE_QUANTITIES, ...t.quantities],
    wrong: type === "trip" ? [] : [...BASE_WRONG, ...t.wrong],
    runningOrder: [...BASE_RUNNING_ORDER, ...t.runningOrder],
  };
}

// Every job Jollimo knows about, for the picker on the roles sheet.
//
// Two lists. `mine` is what this kind of event carries today. `others` is everything else, so a
// committee can take on a job from another kind of event, or one that no kind of event carries at
// all, without starting the event again. That is the answer to "our event is not like the others":
// the templates are a starting point, and this is where you argue with them.
//
// Deduped by title, in stage order, so it reads like the path rather than like a database.
//
// A committee that is not selling tickets is not offered the jobs that only exist to sell them, in
// either list. A trip should never be invited to "set up the ticket types", and its organiser should
// not have to read past it to find the jobs that are really theirs.
export function catalogue(type: EventTypeKey, opts: { ticketingOff?: boolean } = {}): { mine: StepTemplate[]; others: StepTemplate[] } {
  const mine = knowledgeFor(type).steps;
  const have = new Set(mine.map((s) => s.title));
  const seen = new Set<string>();
  const others: StepTemplate[] = [];
  for (const k of EVENT_TYPE_KEYS) {
    for (const s of knowledgeFor(k).steps) {
      if (have.has(s.title) || seen.has(s.title)) continue;
      seen.add(s.title);
      others.push(s);
    }
  }
  for (const s of TICKETED_STEPS) {
    if (have.has(s.title) || seen.has(s.title)) continue;
    seen.add(s.title);
    others.push(s);
  }
  others.sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || b.dueDay - a.dueDay);
  if (!opts.ticketingOff) return { mine, others };
  const notTickets = (s: StepTemplate) => s.link !== "ticketing";
  return { mine: mine.filter(notTickets), others: others.filter(notTickets) };
}

// Budget templates are written in Singapore dollar sized numbers. This turns them into Joe's currency.
export const CURRENCY_FACTOR: Record<Currency, number> = {
  SGD: 1,
  USD: 0.75,
  AUD: 1.1,
  GBP: 0.6,
  EUR: 0.7,
  CNY: 5.0,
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

// The fee. One amount per event, whoever is running it and however big it is: S$50,
// charged in Singapore dollars. The owner's budget shows it in the event's own currency,
// converted at the live rate in lib/rates.ts.
export const FEE_FLAT_SGD = 50;
  

export function roundMoney(n: number): number {
  if (n >= 1000) return Math.round(n / 50) * 50;
  if (n >= 100) return Math.round(n / 10) * 10;
  return Math.round(n);
}
