import { describe, expect, it } from "vitest";
import { CURRENCIES, DEFAULT_CURRENCY, currencyFor, isCurrency } from "@/lib/currencies";

// The currencies an event can be in.
//
// The list is asserted exactly and counted, because it is offered as "the big ten" and a list that
// quietly becomes eleven or nine is a list nobody has thought about.

describe("the currencies on offer", () => {
  it("is ten of them", () => {
    expect(CURRENCIES).toHaveLength(10);
  });

  it("has no code twice", () => {
    expect(new Set(CURRENCIES.map((c) => c.code)).size).toBe(CURRENCIES.length);
  });

  it("is written the way a currency code is written", () => {
    for (const c of CURRENCIES) {
      expect(c.code, c.code).toMatch(/^[A-Z]{3}$/);
    }
  });

  it("has something to print for every one, and something to call it", () => {
    for (const c of CURRENCIES) {
      expect(c.symbol, `${c.code} symbol`).not.toBe("");
      expect(c.name, `${c.code} name`).not.toBe("");
      // Written to read mid-sentence: "per person in yuan", "per person in US dollars". So not a
      // code and not SHOUTING — and not a lower-case check either, because a proper noun keeps its
      // capital. The first version of this test asserted lower case and failed on "US dollars".
      expect(c.name, `${c.code} name`).not.toBe(c.code);
      expect(c.name, `${c.code} name`).not.toBe(c.name.toUpperCase());
    }
  });

  it("keeps the ones this account actually plans in", () => {
    // The ten most traded do not include either of these, and they were substituted in on purpose.
    expect(isCurrency("ZAR")).toBe(true);
    expect(isCurrency("SGD")).toBe(true);
  });

  it("has a default that is on the list", () => {
    expect(isCurrency(DEFAULT_CURRENCY)).toBe(true);
  });
});

describe("reading a currency", () => {
  it("finds one however it was written", () => {
    for (const written of ["CNY", "cny", " cny ", "CnY"]) {
      expect(currencyFor(written).code, written).toBe("CNY");
      expect(currencyFor(written).symbol, written).toBe("¥");
    }
  });

  it("does not pretend to have a symbol for a code it does not know", () => {
    // Better a bare number than the wrong sign in front of it.
    const unknown = currencyFor("XYZ");
    expect(unknown.code).toBe("XYZ");
    expect(unknown.symbol).toBe("");
  });

  it("falls back to the default when there is nothing to read", () => {
    for (const nothing of [null, undefined, "", "   "]) {
      expect(currencyFor(nothing).code).toBe(DEFAULT_CURRENCY);
    }
  });

  it("says yes and no to the right codes", () => {
    expect(isCurrency("eur")).toBe(true);
    expect(isCurrency("XYZ")).toBe(false);
    expect(isCurrency("")).toBe(false);
    expect(isCurrency(null)).toBe(false);
    expect(isCurrency(undefined)).toBe(false);
  });
});
