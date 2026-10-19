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
  /**
   * The same ledger, kept per category: what each participant's money is made of.
   *
   * A budget line was never per block — it is per person underneath (see participantShares), and
   * this is those individual elements held by category, so a set of people can be picked out and
   * their elements added up into a budget of their own. groupBudgets() is the only reader.
   */
  byCatParticipant: Record<string, Record<string, number>>;
}

/**
 * What the headline per-person figure should say.
 *
 * "Per person" is the group total divided by the party, and that is a fine answer until the party is
 * uneven — a line for two of four, a room somebody is carrying alone — and then the average belongs to
 * nobody: it is smaller than what the person paying it will spend, and larger than what the person in
 * nothing will. The ledger already knows every share, so the headline says the range it holds rather
 * than a number no one person will pay.
 *
 * One figure when everybody really is the same, because a range around one number is noise.
 */
export function perPersonSpread(byParticipant: Record<string, number>): { low: number; high: number; even: boolean } {
  const values = Object.values(byParticipant).filter((amount) => Number.isFinite(amount));
  if (values.length === 0) return { low: 0, high: 0, even: true };

  const low = Math.min(...values);
  const high = Math.max(...values);
  // Compared at the cent, which is the precision the money is kept to everywhere else.
  const even = Math.round(low * 100) === Math.round(high * 100);
  return { low, high, even };
}

/**
 * How many places have to sell before the event covers what it costs.
 *
 * THE ONE IDEA FROM THE FINANCE MODULE THAT THIS PRODUCT WAS MISSING. Everything else on this page says
 * what the event comes to; none of it says what has to happen for that to be worth doing. For an event
 * with a price on the door — the types that can sell — that question is: how many places.
 *
 * The cost is the group's whole outlay, not one person's share: the money to cover is what leaves the
 * group (see trip.totalGroup, which is summed rather than multiplied), and a place's worth is what the
 * host KEEPS of it, which is the price less anything taken out per place — Jollimo's own cut, when the
 * organiser is carrying it. A break-even computed on the gross would understate the places needed by
 * exactly that fee.
 *
 * The planned number comes from the event rather than the price: the guest list's heads when there is a
 * guest list, because plus-ones are heads; the party otherwise. When the price nets nothing, or less,
 * there is no break-even to report and the answer says why instead of dividing by it.
 */
export interface BreakEven {
  /** What one place sells for. */
  price: number;
  /** What the host keeps of it, after whatever is taken per place. */
  net: number;
  /** Places needed to cover the cost; null when a place brings nothing, or less. */
  places: number | null;
  /** Places expected: the guest list's heads, or the party. */
  planned: number;
  /** Planned places less the places needed. Negative means the plan does not reach break-even. */
  headroom: number | null;
  reason?: string;
}

export function breakEvenAt({
  cost,
  price,
  takenPerPlace = 0,
  planned = 0,
}: {
  cost: number;
  price: number;
  takenPerPlace?: number;
  planned?: number;
}): BreakEven | null {
  const asked = Number(price) || 0;
  // No price is not a break-even of zero, it is a question nobody asked.
  if (asked <= 0) return null;

  const net = Math.round((asked - Math.max(0, Number(takenPerPlace) || 0)) * 100) / 100;
  const plannedPlaces = Math.max(0, Math.floor(Number(planned) || 0));

  if (net <= 0) {
    return {
      price: asked,
      net,
      places: null,
      planned: plannedPlaces,
      headroom: null,
      reason: "each place brings nothing once the fee is out of it",
    };
  }

  const cover = Math.max(0, Number(cost) || 0);
  const places = Math.ceil(cover / net);
  return {
    price: asked,
    net,
    places,
    planned: plannedPlaces,
    headroom: plannedPlaces ? plannedPlaces - places : null,
  };
}

export function computeBudget(T: Trip): Budget {  const cats = T.categories;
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
  // The per-person elements by category, added to everywhere the ledger above is.
  const byCatParticipant: Record<string, Record<string, number>> = {};
  const catShares = (catId: string, shares: Record<string, number>) => {
    const perCat = (byCatParticipant[catId] ??= {});
    addShares(perCat, shares);
  };
  cats.forEach((c) => {
    totals[c.id] = 0;
    byCatParticipant[c.id] = Object.fromEntries(partyIds.map((id) => [id, 0]));
  });

  const perDay: BudgetDay[] = T.days.map((day, idx) => {
    const bycat: Record<string, number> = {};
    cats.forEach((c) => {
      bycat[c.id] = 0;
    });

    (day.items || []).forEach((it) => {
      const cost = itemCost(it, scope);
      const shares = itemShares(it, scope);
      addShares(byParticipant, shares);
      if (!cost) return;
      let id = it.cat || it.kind || T.defaultCat;
      if (!Object.prototype.hasOwnProperty.call(bycat, id)) id = T.defaultCat;
      bycat[id] += cost;
      catShares(id, shares);
    });

    // The room, counted once and divided between the people it names. Only when a category claims
    // lodging, because that is when the money lands in the total at all — and money with nowhere to
    // land is an error in validate.ts rather than a quiet omission, so the ledger cannot drift from
    // the total it belongs to.
    if (lodgingCat && day.lodging) {
      bycat[lodgingCat.id] += lodgingCost(day.lodging, scope);
      addShares(byParticipant, lodgingShares(day.lodging, scope));
      catShares(lodgingCat.id, lodgingShares(day.lodging, scope));
    }

    if (bufferCat && T.bufferPerDay) {
      bycat[bufferCat.id] += T.bufferPerDay;
      const bufferShares = Object.fromEntries(partyIds.map((id) => [id, T.bufferPerDay as number]));
      addShares(byParticipant, bufferShares);
      catShares(bufferCat.id, bufferShares);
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
    totals[flightsCat.id] += scopedPerPersonAmount(T.flightsPerPerson, flightIds, {
      allocation: "per-person",
    });
    const flightShares = Object.fromEntries(flightIds.map((id) => [id, T.flightsPerPerson as number]));
    addShares(byParticipant, flightShares);
    catShares(flightsCat.id, flightShares);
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
    // Summed from the ledger, not `total × people`: the per-person figure no longer stands for an equal
    // split of everybody's spending, so multiplying it back up would invent money. Σ ledger is the
    // money that actually leaves the group, and it is the same number trip.ts's totalGroup reports.
    groupTotal: Object.values(byParticipant).reduce((sum, amount) => sum + amount, 0),
    diff: T.target - total,
    lodgingCat,
    flightsCat,
    bufferCat,
    maxDay: perDay.reduce((m, r) => Math.max(m, r.total), 0),
    byParticipant,
    byCatParticipant,
  };
}

/* ------------------------------------------------------------ the breakaway budgets */

export interface GroupBudgetMember {
  id: string;
  /** That person's own total — their per-person elements, wherever the lines were scoped. */
  amount: number;
}

export interface GroupBudget {
  id: string;
  name: string;
  /** Members resolved against the party, in roster order. Strangers are not carried. */
  members: GroupBudgetMember[];
  /** What the members pay between them: the group's combined budget. */
  combined: number;
  /** The group's money by category, sorted as the trip's own rows are. Empty ones dropped. */
  rows: BudgetRow[];
}

/**
 * A budget for a named set of people — a couple, a room, the ones who took the train.
 *
 * Every line on the plan is per person underneath, so any configuration of persons has a budget
 * already: their elements, added up. Nothing is re-priced and nothing is scoped here — a group is a
 * way of reading the same money, not a second set of costs — which is why this is a derivation from
 * the ledger rather than a walk over the days. No even split is computed and none is shown: the
 * combined figure and the members' own amounts are the whole of it.
 *
 * Groups may overlap, and a member of no group is still in the party's own figures. A group that
 * resolves to nobody is not shown, because an empty configuration has no budget to read.
 */
export function groupBudgets(T: Trip, b: Budget): GroupBudget[] {
  const groups = T.pack.groups ?? [];
  if (!groups.length) return [];

  const partyIds = scopeFor(T.pack).partyIds;
  const party = new Set(partyIds);

  return groups
    .map((group) => {
      const memberIds = [...new Set(group.participantIds)].filter((id) => party.has(id));
      const members = memberIds.map((id) => ({ id, amount: b.byParticipant[id] ?? 0 }));
      const combined = members.reduce((sum, member) => sum + member.amount, 0);

      const rows = b.rows
        .map((row) => {
          const amount = memberIds.reduce((sum, id) => sum + (b.byCatParticipant[row.id]?.[id] ?? 0), 0);
          return { ...row, amount, pct: combined ? (amount / combined) * 100 : 0 };
        })
        .filter((row) => row.amount > 0);

      return {
        id: group.id,
        name: group.name,
        members,
        combined,
        rows,
      };
    })
    .filter((group) => group.members.length > 0);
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
