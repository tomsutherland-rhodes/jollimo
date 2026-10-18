import { getStore } from "./store";

// What an event costs, and which one is free.
//
// THE DECISION, which is now the whole of the pricing: the FIRST event on an account is free, and every
// event after it is paid up front. Per event, one fee, no subscription and no per-seat — a person who runs
// two events a year pays for two, and a person who plans one pays nothing.
//
// WHY THE FIRST IS FREE. It buys the only thing a new product cannot buy any other way: a real event, with
// a real plan in it, that the person has already decided to use. It also means the invitation flow is
// exercised by somebody before anybody is asked for money — which is the order this product needs, because
// the invitation is what makes it worth paying for.
//
// WHAT IS BUILT AND WHAT IS NOT, stated here rather than discovered later. Built: the rule, the words, and
// the fact that the page which creates an event says which event this is. Not built: taking the money.
// That needs two things this deployment does not have yet — somewhere to record a payment (a column or a
// payments table: a migration) and a provider (Stripe keys). Until both exist, a second event is created
// and NOT charged, and the page says so in as many words rather than pretending a charge happened. A gate
// that refuses without a way to pay would lock an account out of its own product, which is a worse failure
// than an unbilled event.

/** How many events an account gets before the fee applies. One. */
export const FREE_EVENTS = 1;

/**
 * The fee, in minor units, and the currency it is charged in.
 *
 * The currency is the FEE's rather than the event's: a price that changes with the event's own currency is
 * a price nobody can quote, and the old product charged a flat S$50. Both come from the environment so the
 * number can be changed without a deploy of the code, and the default is the number this project has
 * always used.
 *
 * STILL AWAITING ONE CONFIRMATION: the amount. S$50 is what the deleted product charged, and it is the
 * default here rather than a decision anybody made on the record.
 */
export const EVENT_FEE_CENTS = Math.max(0, Math.round(Number(process.env.EVENT_FEE_CENTS ?? "5000") || 0));
export const EVENT_FEE_CURRENCY = (process.env.EVENT_FEE_CURRENCY ?? "SGD").trim().toUpperCase();

/** Whether the account's next event is the free one. Pure, so the rule is testable on its own. */
export function nextEventIsFree(ownedEvents: number): boolean {
  return Math.max(0, ownedEvents) < FREE_EVENTS;
}

/** The fee as words, for a page that has to say a number. */
export function feeLabel(): string {
  return `${EVENT_FEE_CURRENCY} ${(EVENT_FEE_CENTS / 100).toFixed(EVENT_FEE_CENTS % 100 === 0 ? 0 : 2)}`;
}

export interface FeeState {
  /** How many events this account has made. */
  owned: number;
  /** Whether the next one is the free one. */
  free: boolean;
  /** What an event costs after that, as words. */
  label: string;
}

/**
 * Where an account stands with the fee.
 *
 * Counted from the events the account OWNS, not from the events it can see: being added to somebody else's
 * event costs nothing and must not use up the free one. Derived on read rather than stored, which is why
 * the rule needs no migration to be true — and is also why taking the money does.
 */
export async function feeStateFor(accountId: string): Promise<FeeState> {
  const store = await getStore();
  const owned = (await store.list("events", { accountId })).length;
  return { owned, free: nextEventIsFree(owned), label: feeLabel() };
}
