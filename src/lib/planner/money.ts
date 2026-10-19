import type { BlockAnswer, ItemBasis, ParticipantSet, TripDay, TripItem, TripLodging } from "./types";

// What a cost comes to for one person.
//
// Not every cost is per person. A room is bought once and shared; so are a taxi, a bottle of wine and
// a guide. Entering a shared cost as "each" is how a budget for two people counts the accommodation
// twice — which is the mistake this file exists to make impossible, and the reason every sum of
// money in the app goes through it rather than adding `cost` up directly.
//
//   "each"  everybody pays it — a flight seat, a dinner, a ticket
//   "once"  paid once between everybody — a room, a taxi, the guide
//
// A shared cost is divided when it is attributed, so every figure the app shows stays per person and
// the group total is still per person × people. Nothing downstream has to know which was which.
//
// A cost with no basis is "each". Every figure stored before this existed was typed into a field
// labelled "each", so inferring anything else from a missing basis would change what somebody's
// money means without asking. Shared is always written down.

export const ITEM_BASES: ItemBasis[] = ["each", "once"];

export function isBasis(value: unknown): value is ItemBasis {
  return value === "each" || value === "once";
}

/** How many ways a shared cost is divided. Never zero: a trip with nobody on it still costs. */
export function headcount(people: number | null | undefined): number {
  const n = Math.floor(Number(people) || 0);
  return n > 0 ? n : 1;
}

/** An item's basis. Unset or unrecognised is per person, which is what every item used to be. */
export function itemBasis(item: TripItem): ItemBasis {
  return isBasis(item.basis) ? item.basis : "each";
}

/**
 * Lodging's basis, with the same default and for a blunter reason.
 *
 * A room stored without a basis was typed into a field labelled "each" — that is what the app asked
 * for until now — so reading it as shared would silently divide somebody's accommodation by the size
 * of their party. The editor offers "once" for a new room and writes it down; nothing is inferred.
 */
export function lodgingBasis(lodging: TripLodging | undefined): ItemBasis {
  return isBasis(lodging?.basis) ? (lodging?.basis as ItemBasis) : "each";
}

/** What one cost adds to a single person's share of the trip. */
export function perPersonShare(cost: number | null | undefined, basis: ItemBasis, people: number): number {
  const amount = Number(cost) || 0;
  if (!amount) return 0;
  return basis === "once" ? amount / headcount(people) : amount;
}

/* ---------------------------------------------------- the same two, in the old form
 *
 * These are the arithmetic above asked with nothing but a headcount, which is what a pack written
 * before identities existed can answer. They exist for the callers that still ask that way — an older
 * test, a summary — so that there is one implementation rather than two to keep agreeing.
 */

export function itemShare(item: TripItem, people: number): number {
  return itemCost(item, legacyScope(people));
}

export function lodgingShare(lodging: TripLodging | undefined, people: number): number {
  return lodgingCost(lodging, legacyScope(people));
}

/**
 * Who a trip's money is divided between.
 *
 * `participantIds` is the whole roster: everybody the organiser has written down. `partyIds` is the
 * set the trip is actually being costed for, which is the same list until somebody narrows it with
 * `pack.party`. Every per-person figure divides by the party and never by the roster — somebody who
 * dropped out is not paying for the room.
 */
export interface PartyScope {
  participantIds: readonly string[];
  partyIds: readonly string[];
}

/**
 * A scope for a pack that names nobody.
 *
 * Older packs carry a headcount and no identities at all, so they are costed as that many anonymous
 * people — which is exactly what they meant. One id each, so a shared cost divides by the count and
 * an "each" cost stays one person's price.
 */
export function legacyScope(people: number): PartyScope {
  const n = headcount(people);
  const ids = Array.from({ length: n }, (_, i) => `person-${i + 1}`);
  return { participantIds: ids, partyIds: ids };
}

/**
 * Per-participant shares for a cost block.
 *
 * An explicit participant set scopes the item. `once`/`equal` divides the whole amount over just
 * those members; `each`/`per-person` charges the amount to every member. The two-way basis decides
 * the allocation when none is written, which is what every pack written before `allocation` existed
 * says. Nobody on the set means nothing is charged — see the warning in validate.ts, because that is
 * a line that looks priced and costs nothing.
 */
export function participantShares(
  cost: number | null | undefined,
  participantIds: readonly string[],
  options: { basis?: ItemBasis; allocation?: "equal" | "per-person" } = {},
): Record<string, number> {
  const amount = Number(cost) || 0;
  const shares: Record<string, number> = {};
  const ids = [...new Set(participantIds)];
  if (!amount || !ids.length) return shares;

  const equal = options.allocation ? options.allocation === "equal" : options.basis === "once";
  const share = equal ? amount / ids.length : amount;
  ids.forEach((id) => {
    shares[id] = share;
  });
  return shares;
}

/**
 * The same cost, as the figure the pages show: what ONE OF THE PEOPLE IT IS FOR pays.
 *
 * A cost scoped to a subset — two of five sharing one train — is divided between those two and nobody
 * else. There is no group account to absorb the rest, and the three people not on the train are not
 * paying for it.
 *
 * This used to spread the subset's total across the WHOLE party as well, which made every per-head
 * figure an equal split of everybody's spending: a ¥2,500 train for two of five read as ¥500 each,
 * because three people who were not on it were counted as paying. The group total stayed right (it
 * multiplied the fiction back up by the same party size) and each person's own page stayed right (it
 * reads the ledger), so the only pages that were wrong were the ones everybody plans on.
 *
 * The ledger is the same arithmetic kept per head, and `Σ ledger === the group total` is asserted
 * rather than hoped for — see itemTotal() for the other half, which is the money before it is divided.
 */
export function scopedPerPersonAmount(
  cost: number | null | undefined,
  participants: readonly string[],
  options: { basis?: ItemBasis; allocation?: "equal" | "per-person" } = {},
): number {
  const shares = participantShares(cost, participants, options);
  // Every member of the set gets the same share, so one of them is the answer. An empty set — a cost
  // scoped to nobody — is nothing rather than NaN.
  const values = Object.values(shares);
  return values.length ? values[0] : 0;
}

/** Resolve a stored participant set against a universe of ids, dropping strangers and repeats. */
export function scopedParticipantIds(
  universe: readonly string[],
  scope?: { participantIds: string[] },
): string[] {
  const allowed = new Set(universe);
  return scope
    ? [...new Set(scope.participantIds ?? [])].filter((id) => allowed.has(id))
    : [...universe];
}

/** The ids a cost block applies to: the people it names, or the whole party when it names none. */
export function scopedIds(scope: PartyScope, set?: ParticipantSet): string[] {
  return scopedParticipantIds(scope.partyIds, set);
}

/**
 * The people actually ON a block: who it was proposed for, and what they have said about it.
 *
 * Two facts, deliberately kept apart. The plan says who a thing is FOR — the room is for four, the
 * taxi is for three, the dinner is for everybody — and that is the organiser's business. What each
 * person says about their own place is theirs, and it WINS: somebody who says out is out whatever the
 * plan proposed, and somebody who says in is in even if nobody put them there. That is what "who's in
 * is served by the person" means in money.
 *
 * With no answers at all this is exactly scopedIds(), which is what makes every plan written before
 * anybody could answer behave precisely as it did — the same bargain the plan agreement makes.
 *
 * An answer from outside the party is ignored rather than counted: somebody who is not on the trip has
 * no share to confirm, and a stale id from a roster that changed must not conjure one.
 */
export function answeredIds(
  scope: PartyScope,
  proposed: readonly string[],
  answers?: Record<string, BlockAnswer>,
): string[] {
  const party = new Set(scope.partyIds);
  const out = new Set<string>();
  const putThemselvesIn: string[] = [];

  for (const [id, answer] of Object.entries(answers ?? {})) {
    if (!party.has(id)) continue;
    if (answer?.in) putThemselvesIn.push(id);
    else out.add(id);
  }

  const ids = new Set<string>();
  proposed.forEach((id) => {
    if (party.has(id) && !out.has(id)) ids.add(id);
  });
  putThemselvesIn.forEach((id) => ids.add(id));
  return [...ids];
}

/**
 * The people a block is proposed for who have said nothing yet.
 *
 * This is the number the organiser is waiting on, and the one the plan shows rather than deciding for
 * them. Somebody who has answered about a block they were NOT proposed for is not counted here either
 * way: they have said their piece, and what they said was "in", which answeredIds() has already taken.
 */
export function stillToAnswer(
  scope: PartyScope,
  proposed: readonly string[],
  answers?: Record<string, BlockAnswer>,
): string[] {
  const answered = new Set(Object.keys(answers ?? {}));
  const seen = new Set<string>();
  return proposed.filter((id) => {
    if (!scope.partyIds.includes(id) || answered.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** What each participant pays of one item. Empty when nobody is on it. */
export function itemShares(item: TripItem, scope: PartyScope): Record<string, number> {
  const onIt = answeredIds(scope, scopedIds(scope, item.participants), item.answers);
  return participantShares(item.cost, onIt, {
    basis: item.basis,
    allocation: item.allocation,
  });
}

/** What each participant pays of a room. */
export function lodgingShares(lodging: TripLodging | undefined, scope: PartyScope): Record<string, number> {
  if (!lodging) return {};
  const inIt = answeredIds(scope, scopedIds(scope, lodging.participants), lodging.answers);
  return participantShares(lodging.cost, inIt, {
    basis: lodging.basis,
    allocation: lodging.allocation,
  });
}

/**
 * One item, for one person — meaning one of the people it is FOR.
 *
 * NOBODY POOLS MONEY HERE. There is no group account: a cost belongs to the people named on the block,
 * and the only question is how it divides between them. So a room for all five is a fifth each, a train
 * for two is half each, and a cost scoped to one person is theirs entire.
 *
 * This used to divide the whole party's contribution by `partyIds.length` as well, which made every
 * per-head figure an equal split of everybody's spending: a ¥2,500 train taken by two of five read as
 * ¥500 each, because the three people not on it were counted as paying. The group total was still right
 * — it multiplied the fiction back up — and everyone's own page was right, because it reads the ledger
 * rather than this. Every other page was wrong by the difference.
 */
export function itemCost(item: TripItem, scope: PartyScope): number {
  return scopedPerPersonAmount(item.cost, scopedIds(scope, item.participants), {
    basis: item.basis,
    allocation: item.allocation,
  });
}

/** The room, for one person on it. */
export function lodgingCost(lodging: TripLodging | undefined, scope: PartyScope): number {
  if (!lodging) return 0;
  return scopedPerPersonAmount(lodging.cost, scopedIds(scope, lodging.participants), {
    basis: lodging.basis,
    allocation: lodging.allocation,
  });
}

/**
 * What one block costs EVERYBODY — the whole bill, not one person's share of it.
 *
 * The other half of the same fact: a per-person figure needs the people to divide between, and the
 * group total needs the money before it is divided. Summing this over a trip gives what the trip
 * actually costs, without multiplying anything back up.
 */
export function itemTotal(item: TripItem, scope: PartyScope): number {
  const amount = Number(item.cost) || 0;
  if (!amount) return 0;
  const equal = item.allocation ? item.allocation === "equal" : item.basis === "once";
  return equal ? amount : amount * scopedIds(scope, item.participants).length;
}

/** The room as one bill. */
export function lodgingTotal(lodging: TripLodging | undefined, scope: PartyScope): number {
  if (!lodging) return 0;
  const amount = Number(lodging.cost) || 0;
  if (!amount) return 0;
  const equal = lodging.allocation ? lodging.allocation === "equal" : lodging.basis === "once";
  return equal ? amount : amount * scopedIds(scope, lodging.participants).length;
}

/** A day's whole bill: what its blocks and its room cost the group, before anybody divides it. */
export function dayTotalOf(day: TripDay, scope: PartyScope): number {
  let sum = 0;
  for (const item of day.items ?? []) sum += itemTotal(item, scope);
  return sum + lodgingTotal(day.lodging, scope);
}

/**
 * A day's items and its room, for one person. The buffer is not in here: it belongs to the trip, and
 * both callers add it in the same place so a day cannot cost two different amounts on two pages.
 */
export function dayCost(day: TripDay, scope: PartyScope): number {
  let sum = 0;
  for (const item of day.items ?? []) sum += itemCost(item, scope);
  return sum + lodgingCost(day.lodging, scope);
}

/** Add one block's shares into a running per-participant ledger. */
export function addShares(ledger: Record<string, number>, shares: Record<string, number>): void {
  Object.entries(shares).forEach(([id, amount]) => {
    ledger[id] = (ledger[id] ?? 0) + amount;
  });
}

/* ------------------------------------------------------------- the old two-arg forms
 *
 * The per-person helpers the pages used before scopes existed. They are the same arithmetic with an
 * anonymous scope, so a caller with a headcount and nothing else still gets one implementation.
 */

/** What one day comes to for one person. */
export function dayShare(day: TripDay, people: number): number {
  return dayCost(day, legacyScope(people));
}

/** True when this cost is split rather than paid by each. For saying so on the page. */
export function isShared(basis: ItemBasis): boolean {
  return basis === "once";
}
