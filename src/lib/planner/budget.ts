import {
  addShares,
  itemCost,
  itemShares,
  lodgingCost,
  lodgingShares,
  scopedParticipantIds,
  scopedPerPersonAmount,
} from "./money";
import { scopeFor } from "./sets";
import type { CategorySource, Trip, TripCategory, TripDay } from "./types";

// The budget maths, ported from computeBudget() in the prototype's engine/pages.js.
//
// Four rules decide where money lands, and they are the whole of it:
//   source: 'flights'  -> budget.flightsPerPerson, a one-off, not attached to any day
//   source: 'lodging'  -> the sum of day.lodging.cost, divided between the party
//   source: 'buffer'   -> budget.bufferPerDay, every day
//   no source          -> itinerary items whose `cat` (or failing that `kind`) matches the id,
//                         and anything unrecognised falls to the pack's default category
//
// An item with no cost, or a cost of zero, contributes nothing and never creates a category column.
//
// Every figure that comes out of here is per person, and a cost marked "once" is divided before it
// is counted. So `total * people` is still the group total — see money.ts for the division.

export interface BudgetDay {
  day: number;
  city: string;
  title: string;
  bycat: Record<string, number>;
  total: number;
}

export interface BudgetRow {
  id: string;
  label: string;
  color: string;
  source: CategorySource | null;
  amount: number;
  pct: number;
}

export interface Budget {
  rows: BudgetRow[];
  totals: Record<string, number>;
  perDay: BudgetDay[];
  total: number;
  target: number;
  people: number;
  groupTotal: number;
  /** Target minus total. Positive means under. */
  diff: number;
  lodgingCat?: TripCategory;
  flightsCat?: TripCategory;
  bufferCat?: TripCategory;
  /** The tallest day, so the stacked chart can scale to it. */
  maxDay: number;
  /** Spend attributed to each canonical participant. */
  byParticipant: Record<string, number>;
}

export function computeBudget(T: Trip): Budget {
  const cats = T.categories;
  // Who the money is divided between, decided once, in the one place the itinerary also asks. A cost
  // scoped to a subset is spread across the party (see money.ts), so every figure here is per person
  // and the ledger below is the same money kept per head.
  const scope = scopeFor(T.pack);
  const partyIds = scope.partyIds;
  const partySize = partyIds.length;
  const flightIds = scopedParticipantIds(partyIds, T.pack.budget?.flightsParticipants);

  const srcCat = (src: CategorySource) => cats.filter((c) => c.source === src)[0];
  const lodgingCat = srcCat("lodging");
  const bufferCat = srcCat("buffer");
  const flightsCat = srcCat("flights");

  const totals: Record<string, number> = {};
  const byParticipant: Record<string, number> = Object.fromEntries(partyIds.map((id) => [id, 0]));
  cats.forEach((c) => {
    totals[c.id] = 0;
  });

  const perDay: BudgetDay[] = T.days.map((day, idx) => {
    const bycat: Record<string, number> = {};
    cats.forEach((c) => {
      bycat[c.id] = 0;
    });

    (day.items || []).forEach((it) => {
      const cost = itemCost(it, scope);
      addShares(byParticipant, itemShares(it, scope));
      if (!cost) return;
      let id = it.cat || it.kind || T.defaultCat;
      if (!Object.prototype.hasOwnProperty.call(bycat, id)) id = T.defaultCat;
      bycat[id] += cost;
    });

    // The room, counted once and divided between the people it names. Only when a category claims
    // lodging, because that is when the money lands in the total at all — and money with nowhere to
    // land is an error in validate.ts rather than a quiet omission, so the ledger cannot drift from
    // the total it belongs to.
    if (lodgingCat && day.lodging) {
      bycat[lodgingCat.id] += lodgingCost(day.lodging, scope);
      addShares(byParticipant, lodgingShares(day.lodging, scope));
    }

    if (bufferCat && T.bufferPerDay) {
      bycat[bufferCat.id] += T.bufferPerDay;
      partyIds.forEach((id) => {
        byParticipant[id] = (byParticipant[id] ?? 0) + T.bufferPerDay;
      });
    }

    let total = 0;
    cats.forEach((c) => {
      total += bycat[c.id];
      totals[c.id] += bycat[c.id];
    });

    return { day: idx + 1, city: day.city, title: day.title, bycat, total };
  });

  // Flights are a one-off cost, so they are in the total but on no day.
  if (flightsCat) {
    totals[flightsCat.id] += scopedPerPersonAmount(T.flightsPerPerson, flightIds, partySize, {
      allocation: "per-person",
    });
    flightIds.forEach((id) => {
      byParticipant[id] = (byParticipant[id] ?? 0) + T.flightsPerPerson;
    });
  }

  let total = 0;
  cats.forEach((c) => {
    total += totals[c.id];
  });

  const rows: BudgetRow[] = cats
    .map((c) => ({
      id: c.id,
      label: c.label,
      color: c.color,
      source: c.source ?? null,
      amount: totals[c.id],
      pct: total ? (totals[c.id] / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    rows,
    totals,
    perDay,
    total,
    target: T.target,
    people: partySize,
    groupTotal: total * partySize,
    diff: T.target - total,
    lodgingCat,
    flightsCat,
    bufferCat,
    maxDay: perDay.reduce((m, r) => Math.max(m, r.total), 0),
    byParticipant,
  };
}

export interface ScalingRow {
  travellers: number;
  /** Per person, for the rooms alone. */
  roomsPerPerson: number;
  /** Everything that does not move with headcount. */
  fixed: number;
  /** Raw, before display rounding. */
  perPerson: number;
  groupTotal: number;
  isUs: boolean;
}

/**
 * What the trip costs at other group sizes.
 *
 * Only meaningful when rooms are actually modelled: a room is priced per night, not per head, so
 * accommodation is the one line that moves as the group grows. With no lodging costs there is
 * nothing here that would not be a lie, which is why the caller hides the whole section.
 */
export function scalingRows(T: Trip, b: Budget): ScalingRow[] {
  const lodgingMoney = b.lodgingCat ? b.totals[b.lodgingCat.id] : 0;
  if (!b.lodgingCat || lodgingMoney <= 0) return [];

  const fixed = b.total - lodgingMoney;
  const roomGroup = lodgingMoney * b.people;
  const maxN = Math.max(6, b.people + 2);

  const rows: ScalingRow[] = [];
  for (let n = 1; n <= maxN; n++) {
    const perPerson = fixed + roomGroup / n;
    rows.push({
      travellers: n,
      roomsPerPerson: roomGroup / n,
      fixed,
      perPerson,
      groupTotal: Math.round(perPerson * n),
      isUs: n === b.people,
    });
  }
  return rows;
}

/**
 * A day that costs more than 1.6x its even share of the target. Used to flag a heavy day in the
 * day table, which is how an organiser spots the day they overspent on before the trip is over.
 */
export function isHeavyDay(T: Trip, dayTotal: number): boolean {
  if (!T.target) return false;
  return dayTotal > (T.target / (T.totalDays || 1)) * 1.6;
}

/** The columns of the day table: every category except the one-off flights. */
export function tableColumns(T: Trip): TripCategory[] {
  return T.categories.filter((c) => c.source !== "flights");
}

/** Everything except flights, which is what you actually spend once you are there. */
export function groundTotal(b: Budget): number {
  return b.total - (b.flightsCat ? b.totals[b.flightsCat.id] : 0);
}

export function dayFor(T: Trip, n: number): TripDay | undefined {
  return T.days[n - 1];
}
