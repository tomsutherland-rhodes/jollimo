import { describe, expect, it } from "vitest";
import {
  FEE_REFUNDED_WITH_TICKET,
  HANDLING_RATE,
  carrierOf,
  chargeFor,
  handlingOn,
  seatingOf,
  sellsTickets,
} from "@/lib/tickets";

// The one calculation somebody's money depends on: Jollimo's 5% of a ticket, and who carries it.
//
// Two decisions are locked by tests here rather than by hope — the rate itself, and the fact that a refund
// never gives the fee back. Both are the kind of thing a later patch could change by accident in a Stripe
// call, which is why they are named constants with assertions on them.

describe("the handling fee", () => {
  it("is 5% of the ticket's face value", () => {
    expect(HANDLING_RATE).toBe(0.05);
    expect(handlingOn(150)).toBe(7.5);
    expect(handlingOn(1000)).toBe(50);
    expect(handlingOn(19)).toBe(0.95);
  });

  it("rounds to the penny rather than leaving a third decimal", () => {
    // 5% of 12.34 is 0.617 — which would become 0.617 somewhere in a database and never match a receipt.
    expect(handlingOn(12.34)).toBe(0.62);
    expect(handlingOn(0.1)).toBe(0.01);
  });

  it("is nothing on a free ticket, because 5% of nothing is nothing", () => {
    expect(handlingOn(0)).toBe(0);
    expect(chargeFor(0, "buyer")).toEqual({ face: 0, handling: 0, charge: 0, applicationFee: 0 });
  });

  it("treats a nonsense price as no money rather than as a negative charge", () => {
    expect(handlingOn(-50)).toBe(0);
    expect(handlingOn(Number.NaN)).toBe(0);
    expect(chargeFor(Number.NaN, "organiser").charge).toBe(0);
  });
});

describe("who carries it", () => {
  it("the buyer: the fee is added to what they pay, and the organiser keeps the face value", () => {
    const charged = chargeFor(150, "buyer");
    expect(charged).toEqual({ face: 150, handling: 7.5, charge: 157.5, applicationFee: 7.5 });
  });

  it("the organiser: the buyer pays the face value, and the fee comes out of the proceeds", () => {
    const charged = chargeFor(150, "organiser");
    expect(charged).toEqual({ face: 150, handling: 7.5, charge: 150, applicationFee: 7.5 });
  });

  it("takes the same 5% whichever way it is carried — only the charge differs", () => {
    for (const face of [19, 150, 1000, 275]) {
      const buyer = chargeFor(face, "buyer");
      const organiser = chargeFor(face, "organiser");
      expect(buyer.applicationFee).toBe(organiser.applicationFee);
      // Close rather than exact: the difference of two rounded numbers is a float that is a hair off. Money
      // is rounded to the penny here; arithmetic on it is not exact, which is why nothing does that.
      expect(buyer.charge - organiser.charge).toBeCloseTo(buyer.handling, 10);
    }
  });

  it("reads the carrier off the event's own answer, defaulting to the organiser", () => {
    expect(carrierOf({ passFeeOn: true })).toBe("buyer");
    expect(carrierOf({ passFeeOn: false })).toBe("organiser");
    // Absent is an event made before the question existed, and the safer default is the one where the
    // price on the poster is the price the buyer pays.
    expect(carrierOf({})).toBe("organiser");
    expect(carrierOf({ passFeeOn: null })).toBe("organiser");
  });
});

describe("the fee is not refundable", () => {
  it("never comes back with a refunded ticket — it is a decision, not a default", () => {
    // The organiser refunds from their own Stripe account and carries the whole cost of that decision. No
    // button here, no reversal, no exception — see the note in lib/tickets.ts.
    expect(FEE_REFUNDED_WITH_TICKET).toBe(false);
  });
});

describe("seated or standing", () => {
  it("reads off the event, and unseated is the default", () => {
    expect(seatingOf({ seated: true })).toBe("seated");
    expect(seatingOf({ seated: false })).toBe("standing");
    expect(seatingOf({})).toBe("standing");
    expect(seatingOf({ seated: null })).toBe("standing");
  });
});

describe("whether an event has tickets at all", () => {
  it("always does when it is arranged for other people — a school trip and a paid dinner are sales", () => {
    expect(sellsTickets({ audience: "them", sellable: false, askedToSell: false })).toBe(true);
    expect(sellsTickets({ audience: "them", sellable: true, askedToSell: false })).toBe(true);
  });

  it("never does for a type that is not sold, whatever the audience says", () => {
    // A visit and a BBQ among friends are costs split between the people on them. If a stale hidden box ever
    // arrives ticked, this is the rule that ignores it — the form's hidden sections are CSS, not a guard.
    expect(sellsTickets({ audience: "us", sellable: false, askedToSell: false })).toBe(false);
    expect(sellsTickets({ audience: "us", sellable: false, askedToSell: true })).toBe(false);
  });

  it("does for a type that can go either way, only when the question was answered yes", () => {
    expect(sellsTickets({ audience: "us", sellable: true, askedToSell: false })).toBe(false);
    expect(sellsTickets({ audience: "us", sellable: true, askedToSell: true })).toBe(true);
  });
});

describe("a comped account's tickets", () => {
  it("pays no handling at all, whichever way the fee would have been carried", () => {
    // The master's own fundraiser: nothing to Jollimo, nothing added to the buyer's total on its behalf.
    expect(chargeFor(150, "buyer", { comped: true })).toEqual({ face: 150, handling: 0, charge: 150, applicationFee: 0 });
    expect(chargeFor(150, "organiser", { comped: true })).toEqual({ face: 150, handling: 0, charge: 150, applicationFee: 0 });
  });

  it("leaves everybody else's tickets exactly as they were", () => {
    expect(chargeFor(150, "buyer").handling).toBe(7.5);
    expect(chargeFor(150, "buyer").charge).toBe(157.5);
  });
});