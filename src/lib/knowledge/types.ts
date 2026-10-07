import type { EventTypeKey, MoneyDirection, Phase, SeatKey, Stage } from "@/lib/types";

// Jollimo's knowledge, written once. It stamps an event when Joe starts one.

export interface StepTemplate {
  /** Stable slug for the handful of steps the code has to find again later, like the one that
   *  ticks itself when the event goes live. Never shown to anybody. See migration 0017. */
  key?: string;
  seat: SeatKey;
  stage: Stage;
  title: string;
  note: string; // what Jollimo says about it
  dueDay: number; // days before the event
  link?: string; // a page on the site that does this step, relative to the event
}

export interface BudgetTemplate {
  seat: SeatKey;
  title: string;
  direction: MoneyDirection;
  perHead?: number; // in SGD-ish units, scaled by currency
  fixed?: number;
  isSpare?: boolean;
}

export interface QuantityRule {
  seat: SeatKey;
  item: string;
  unit: string;
  perHead: number;
  hotFactor?: number; // multiply when it is hot
  margin: number; // 0.15 means add 15 percent
  isSpare?: boolean;
  minimum?: number;
}

export interface WrongTemplate {
  seat: SeatKey;
  problem: string;
  spare: string;
  planB: string;
}

export interface RunningOrderTemplate {
  phase: Phase;
  offsetMinutes: number; // from the start time
  what: string;
  who: SeatKey;
  /** Which day of a multi-day gathering, counting from one. Absent means the first. */
  day?: number;
  /** What the activity involves, where it happens, and whether travellers choose it. See migration
   *  0031: a weekend away is a set of activities that some of the group do, not a day everybody does
   *  all of. */
  note?: string;
  place?: string;
  signup?: boolean;
}

export interface EventTypeKnowledge {
  key: EventTypeKey;
  name: string;
  blurb: string;
  example: string;
  icon: string; // the emoji this kind of event starts with
  extraSeats: SeatKey[]; // beyond the eight core seats
  firstSeats: SeatKey[]; // the two or three to hand over first
  omitBase?: string[]; // base running order lines this type replaces, matched by how they start
  hasTarget?: boolean; // ask for a money target when starting
  steps: StepTemplate[];
  budget: BudgetTemplate[];
  quantities: QuantityRule[];
  wrong: WrongTemplate[];
  runningOrder: RunningOrderTemplate[];
  startTime: string; // HH:MM
}

export interface SeatDescription {
  key: SeatKey;
  name: string;
  short: string;
  job: string; // in plain words, what Joe is asking of someone
  onTheDay: string;
}
