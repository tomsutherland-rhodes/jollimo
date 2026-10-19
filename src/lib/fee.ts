import { DEFAULT_CURRENCY, currencyFor } from "./currencies";
import { getStore } from "./store";

// What an event costs, and which one is free.
//
// THE DECISION, which is the whole of the pricing: the FIRST event on an account is free, and every event
// after it is paid up front. Per event, one fee, no subscription and no per-seat — a person who runs two
// events a year pays for two, and a person who plans one pays nothing.
//
// WHY THE FIRST IS FREE. It buys the only thing a new product cannot buy any other way: a real event, with
// a real plan in it, that the person has already decided to use. It also means the invitation flow is
// exercised by somebody before anybody is asked for money — which is the order this product needs, because
// the invitation is what makes it worth paying for.
//
// WHAT IS BUILT AND WHAT IS NOT, stated here rather than discovered later. Built: the rule, the prices, and
// the fact that the page which creates an event says which event this is and what it costs. Not built:
// taking the money. That needs two things this deployment does not have yet — somewhere to record a payment
// (a column or a payments table: a migration) and a provider (Stripe keys). Until both exist, a second event
// is created and NOT charged, and the page says so in as many words rather than pretending a charge
// happened. A gate that refuses without a way to pay would lock an account out of its own product, which is
// a worse failure than an unbilled event.

/** How many events an account gets before the fee applies. One. */
export const FREE_EVENTS = 1;

/**
 * The published price list, in MAJOR units — 50 is fifty dollars, and 5500 is five thousand five hundred
 * yen rather than fifty-five hundred cents.
 *
 * A PRICE LIST RATHER THAN A CONVERSION. Every currency the app offers has its own number here, anchored to
 * S$50 and rounded to something quotable, because a fee that is converted at render time is a fee that
 * changes between the page somebody read and the invoice they got — and because two people in the same
 * country must be quoted the same figure on the same day. The approximate rate each number came from is in
 * the comment beside it; when the rates move far enough to make one of these read wrong, this table is the
 * one place to change it, and the change is a decision rather than an accident of the day's market.
 *
 * MAJOR UNITS BECAUSE OF JPY. Yen has no minor unit, so storing everything as "cents" would make a ¥5,500
 * event either 100× too cheap or 100× too expensive depending on which way the adapter rounded. A payment
 * provider adapter takes major units and knows which currencies have decimals.
 */
const FEE_PRICES: Record<string, number> = {
  //  50 Singapore dollars, the anchor.
  SGD: 50,
  //  ≈0.78 USD per SGD.
  USD: 39,
  //  ≈0.71 EUR per SGD.
  EUR: 35,
  //  ≈0.60 GBP per SGD.
  GBP: 30,
  //  ≈114 JPY per SGD. A whole number, because yen is.
  JPY: 5500,
  //  ≈5.4 CNY per SGD.
  CNY: 270,
  //  ≈1.18 AUD per SGD.
  AUD: 59,
  //  ≈1.06 CAD per SGD.
  CAD: 53,
  //  ≈0.66 CHF per SGD.
  CHF: 33,
  //  ≈13.0 ZAR per SGD.
  ZAR: 650,
};

/** The currency the price list is anchored to, and the one an event gets by default. */
export const FEE_ANCHOR = "SGD";

export interface Fee {
  /** The currency the fee is charged in — the EVENT's, not a fixed one. */
  code: string;
  /** In major units: 50 is fifty dollars, 5500 is five thousand five hundred yen. */
  amount: number;
  /** As words, for a page that has to say a number: "S$50", "R650", "¥5,500", "CHF 33". */
  label: string;
}

/** A figure with thousands separated and no decimals, which is how every price here is written. */
function grouped(amount: number): string {
  return Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * The fee in a given currency.
 *
 * A currency the app does not offer (or one that was somehow named and not priced) falls back to the
 * ANCHOR rather than being converted at a rate nobody published: quoting a number this file does not
 * stand behind is worse than quoting the one it does, and the label says which it is.
 */
export function feeFor(code?: string | null): Fee {
  const wanted = String(code ?? "").trim().toUpperCase();
  const priced = wanted in FEE_PRICES ? wanted : FEE_ANCHOR;
  const amount = FEE_PRICES[priced];
  const { symbol } = currencyFor(priced);

  // "S$50" and "R650", but "CHF 33": a symbol that is a word needs the space or it reads as one, and a
  // single letter does not — "R 650" is not how rand is written, and neither is "$ 50".
  const gap = /^[A-Za-z]{2,}$/.test(symbol) ? " " : "";

  return { code: priced, amount, label: `${symbol}${gap}${grouped(amount)}` };
}

/** Whether the account's next event is the free one. Pure, so the rule is testable on its own. */
export function nextEventIsFree(ownedEvents: number): boolean {
  return Math.max(0, ownedEvents) < FREE_EVENTS;
}

/**
 * The accounts that never pay: the master and the original.
 *
 * A COMP, not a discount, and it belongs in the deployment's environment rather than in a column, because it
 * is not product data — it is "these two people built this and do not charge themselves". Kept as addresses
 * rather than ids so it can be set before either account exists on a fresh database, and matched
 * case-insensitively because an address is matched, never displayed.
 *
 * JOLLIMO_COMP_ACCOUNTS is a comma-separated list. An empty or missing value comps nobody, which is the
 * right default: a comp that leaks on a misconfiguration charges no one and tells no one.
 */
export function compedAccounts(): string[] {
  return (process.env.JOLLIMO_COMP_ACCOUNTS ?? "")
    .split(",")
    .map((one) => one.trim().toLowerCase())
    .filter(Boolean);
}

/** Whether this account pays nothing, for the event fee or for a ticket's handling. */
export function isComped(identity: { email?: string | null; accountId?: string | null }): boolean {
  const comped = compedAccounts();
  if (comped.length === 0) return false;

  const email = String(identity.email ?? "").trim().toLowerCase();
  const id = String(identity.accountId ?? "").trim();
  return (email !== "" && comped.includes(email)) || (id !== "" && comped.includes(id));
}

export interface FeeState {
  /** How many events this account has made. */
  owned: number;
  /** Whether the next one is the free one — or every one is, because the account is comped. */
  free: boolean;
  /** Whether this account never pays, which is why `free` is true however many events it has. */
  comped: boolean;
  /** What an event costs after that, in the currency the event will be in. */
  fee: Fee;
}

/**
 * Where an account stands with the fee.
 *
 * Counted from the events the account OWNS, not from the events it can see: being added to somebody else's
 * event costs nothing and must not use up the free one. Derived on read rather than stored, which is why
 * the rule needs no migration to be true — and is also why taking the money does.
 *
 * A COMPED ACCOUNT IS ALWAYS FREE and always says so: the page must not tell the master "this one is
 * S$50" and then charge nothing, because a page that lies about money teaches people not to read it.
 *
 * `currency` is the currency the event being started will be in, so the price matches the figure the rest
 * of the page will be in. It defaults to the currency a new event gets.
 */
export async function feeStateFor(
  accountId: string,
  currency: string = DEFAULT_CURRENCY,
  email?: string | null,
): Promise<FeeState> {
  const comped = isComped({ accountId, email });
  const store = await getStore();
  const owned = (await store.list("events", { accountId })).length;

  return { owned, comped, free: comped || nextEventIsFree(owned), fee: feeFor(currency) };
}
