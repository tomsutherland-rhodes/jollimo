// What a ticket costs, and who pays Jollimo's share of it.
//
// THE FEE IS 5% OF THE TICKET'S FACE VALUE, and the organiser decides who carries it: the buyer, as a line
// of their own at checkout, or the organiser, out of what they receive. "Stripe will settle directly" —
// there is no invoice, no payout arrangement and no reconciliation: the 5% is an application fee on the
// charge, so the money splits where the money is taken.
//
// THE FEE IS NOT REFUNDABLE, and that is a decision rather than a default. The organiser can refund a
// ticket from their own Stripe account, in full or in part, and they carry the whole cost of that decision
// — the face value, the card fees Stripe does not return, and the 5% already earned. Jollimo has no part in
// a refund: no button, no reversal, no exception. `FEE_REFUNDED_WITH_TICKET` exists as a constant so that a
// future patch has to change a named thing and read this comment, rather than quietly adding a flag to a
// Stripe call.
//
// The arithmetic lives here, pure, because it is the one calculation in this product that somebody's money
// depends on: the checkout uses it, the organiser's dashboard will use it, and the tests hold it to the
// penny.

/** Jollimo's share of a ticket, as a fraction of its face value. */
export const HANDLING_RATE = 0.05;

/** Who carries the 5%: the person buying, or the organiser out of what they receive. */
export type FeeCarrier = "buyer" | "organiser";

/**
 * Whether a refund gives Jollimo's fee back. It does not, ever, for any reason.
 *
 * Read the note at the top before changing this: the organiser decides whether to refund a ticket, from
 * their own account, and the handling fee is not part of that decision.
 */
export const FEE_REFUNDED_WITH_TICKET = false;

/** Money in major units, to the penny. The storefront's currency is the event's. */
function round(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/** Jollimo's share of one ticket at this face value. */
export function handlingOn(face: number): number {
  const value = Number.isFinite(face) ? Math.max(0, face) : 0;
  return round(value * HANDLING_RATE);
}

export interface Charged {
  /** What the ticket is sold for — what the organiser put on the poster. */
  face: number;
  /** Jollimo's 5% of the face value. */
  handling: number;
  /** What the buyer is actually charged: the face value, plus the handling if they carry it. */
  charge: number;
  /**
   * What the platform takes from the charge, in major units — the `application_fee_amount` of a direct
   * charge. It is the same number whichever way the fee is carried; what changes is whether it was added
   * to the charge or taken out of the organiser's proceeds.
   */
  applicationFee: number;
}

/**
 * One ticket, priced and split.
 *
 * Both carriers come to the same 5%; they differ in what the buyer sees and what the organiser keeps:
 *
 *   buyer      face 150 → buyer pays 157.50, Jollimo takes 7.50, the organiser keeps 150 less card fees.
 *   organiser  face 150 → buyer pays 150.00, Jollimo takes 7.50, the organiser keeps 142.50 less card fees.
 *
 * "Less card fees" is Stripe's own charge on the connected account and is deliberately not modelled here:
 * this file prices Jollimo's share, and pretending to know a rate that varies by country, card and account
 * would be a number that is wrong on somebody's statement.
 */
export function chargeFor(face: number, carrier: FeeCarrier, options: { comped?: boolean } = {}): Charged {
  const value = Number.isFinite(face) ? Math.max(0, face) : 0;
  // A COMPED ACCOUNT IS COMPED ON TICKETS TOO. Jollimo takes nothing from the master's own fundraiser, and
  // nothing is added to the buyer's total on its behalf — so the charge is the face value either way.
  const handling = options.comped ? 0 : handlingOn(value);

  return {
    face: round(value),
    handling,
    charge: carrier === "buyer" ? round(value + handling) : round(value),
    applicationFee: handling,
  };
}

/**
 * How the seats work on an event, which decides what a ticket is.
 *
 * SEATED: a ticket is a place, so it carries a name and a dietary note — a table of eight is one order and
 * eight attendees, and the door list is a list of people. NOT SEATED: a ticket is a head, the buyer is
 * asked how many, and the door needs a count rather than a roll-call.
 */
export type Seating = "seated" | "standing";

export function seatingOf(event: { seated?: boolean | null }): Seating {
  return event.seated ? "seated" : "standing";
}

/** The fee's carrier, from the event's own answer. Off means the organiser carries it. */
export function carrierOf(event: { passFeeOn?: boolean | null }): FeeCarrier {
  return event.passFeeOn ? "buyer" : "organiser";
}

/**
 * Whether an event has tickets at all.
 *
 * THE QUESTION SAGE ASKED, and the answer is not "every event". A visit, a BBQ, a weekend among friends —
 * money there is a cost being split, and a split is not a sale: there is no price on a poster, nobody to
 * refund, and 5% of a shared cottage would be Jollimo taking a cut of somebody's holiday. So tickets exist
 * only where money actually changes hands for admission:
 *
 *   for other people        ALWAYS. A school trip and a paid dinner are events arranged for other people,
 *                           and the money is theirs to collect.
 *   for us, a sold type     ONLY IF ASKED. "Do people pay to come?" — a party can go either way, so the
 *                           form asks one gentle question rather than assuming.
 *   for us, anything else   NEVER. Hence `sellable` on the module: a type that is never sold says so, and
 *                           the question is not even offered.
 *
 * Enforced HERE rather than in the form's markup, because the form's conditional sections are CSS: a hidden
 * section is a section whose checkboxes still submit, and a rule held only by `display: none` is not a rule.
 */
export function sellsTickets(input: { audience: string; sellable: boolean; askedToSell: boolean }): boolean {
  if (input.audience === "them") return true;
  return input.sellable && input.askedToSell;
}
