import type { ItemBasis, TripDay, TripItem, TripLodging } from "./types";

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

export function itemShare(item: TripItem, people: number): number {
  return perPersonShare(item.cost, itemBasis(item), people);
}

export function lodgingShare(lodging: TripLodging | undefined, people: number): number {
  return lodging ? perPersonShare(lodging.cost, lodgingBasis(lodging), people) : 0;
}

/** What one day comes to for one person. The one place that answers it. */
export function dayShare(day: TripDay, people: number): number {
  let sum = 0;
  for (const item of day.items ?? []) sum += itemShare(item, people);
  sum += lodgingShare(day.lodging, people);
  return sum;
}

/** True when this cost is split rather than paid by each. For saying so on the page. */
export function isShared(basis: ItemBasis): boolean {
  return basis === "once";
}
