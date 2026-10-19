import { describe, expect, it, vi } from "vitest";
import { CURRENCIES, DEFAULT_CURRENCY } from "@/lib/currencies";

// The pricing rule, on its own.
//
// First event free; every one after it paid up front, per event, in the currency the event is in. These are
// the assertions that keep the rule true while the charging is still to come — and the ones that will catch
// a price changing by accident, because a fee that moves quietly is a business model changing quietly.

const h = vi.hoisted(() => ({ events: [] as unknown[] }));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    list: async () => h.events,
  }),
}));

const { FEE_ANCHOR, feeFor, feeStateFor, nextEventIsFree } = await import("@/lib/fee");

describe("which event is free", () => {
  it("is the first one, and only the first", () => {
    expect(nextEventIsFree(0)).toBe(true);
    expect(nextEventIsFree(1)).toBe(false);
    expect(nextEventIsFree(2)).toBe(false);
    expect(nextEventIsFree(50)).toBe(false);
  });

  it("treats a nonsense count as no events rather than as a reason to charge", () => {
    expect(nextEventIsFree(-3)).toBe(true);
  });
});

describe("the price list", () => {
  it("prices every currency the app offers, so no event is ever quoted in somebody else's money", () => {
    for (const currency of CURRENCIES) {
      const fee = feeFor(currency.code);
      expect(fee.code, `${currency.code} is not priced`).toBe(currency.code);
      expect(fee.amount, `${currency.code} has no price`).toBeGreaterThan(0);
    }
  });

  it("is anchored to S$50", () => {
    expect(FEE_ANCHOR).toBe("SGD");
    expect(feeFor("SGD")).toEqual({ code: "SGD", amount: 50, label: "S$50" });
    expect(DEFAULT_CURRENCY).toBe("SGD");
  });

  it("is a published list, not a live rate: the numbers are the ones written down", () => {
    // Exact, deliberately. If one of these changes it should be because somebody decided to, and this is
    // the line that makes them say so.
    expect(feeFor("USD").amount).toBe(39);
    expect(feeFor("EUR").amount).toBe(35);
    expect(feeFor("GBP").amount).toBe(30);
    expect(feeFor("JPY").amount).toBe(5500);
    expect(feeFor("CNY").amount).toBe(270);
    expect(feeFor("AUD").amount).toBe(59);
    expect(feeFor("CAD").amount).toBe(53);
    expect(feeFor("CHF").amount).toBe(33);
    expect(feeFor("ZAR").amount).toBe(650);
  });

  it("stays in the same order of magnitude as the anchor, so a typo cannot charge somebody a thousandfold", () => {
    // A rough band rather than a rate: the point is that 50 Singapore dollars cannot come out as 50 yen or
    // 5000 rand. Loose enough for the published numbers, tight enough to catch a decimal point.
    const anchor = feeFor("SGD").amount;
    expect(feeFor("JPY").amount / anchor).toBeGreaterThan(50); // yen is small
    expect(feeFor("JPY").amount / anchor).toBeLessThan(500);
    expect(feeFor("ZAR").amount / anchor).toBeGreaterThan(5);
    expect(feeFor("ZAR").amount / anchor).toBeLessThan(50);
    for (const code of ["USD", "EUR", "GBP", "AUD", "CAD", "CHF"]) {
      const ratio = feeFor(code).amount / anchor;
      expect(ratio, `${code} is out of band`).toBeGreaterThan(0.4);
      expect(ratio, `${code} is out of band`).toBeLessThan(1.6);
    }
  });
});

describe("saying the price", () => {
  it("puts the symbol first, with no space where the symbol is a sign", () => {
    expect(feeFor("SGD").label).toBe("S$50");
    expect(feeFor("ZAR").label).toBe("R650");
    expect(feeFor("EUR").label).toBe("€35");
    expect(feeFor("CNY").label).toBe("¥270");
    expect(feeFor("JPY").label).toBe("JP¥5,500");
    // A dollar sign is not a figure, so "$50" rather than "$ 50" — the same rule that makes "R650" rand.
    expect(feeFor("USD").label).toBe("$39");
  });

  it("puts a space after a symbol that is letters, so it does not read as one word", () => {
    expect(feeFor("CHF").label).toBe("CHF 33");
  });

  it("groups thousands rather than printing a wall of digits", () => {
    expect(feeFor("JPY").label).toContain("5,500");
  });

  it("falls back to the anchor rather than inventing a rate for a currency nobody priced", () => {
    expect(feeFor("XYZ")).toMatchObject({ code: "SGD", amount: 50 });
    expect(feeFor("")).toMatchObject({ code: "SGD" });
    expect(feeFor(null)).toMatchObject({ code: "SGD" });
  });

  it("takes the case it is given, not the case it wants", () => {
    expect(feeFor("zar")).toMatchObject({ code: "ZAR", amount: 650 });
  });
});

describe("where an account stands", () => {
  it("says free for an account with no events, in the currency the event will be in", async () => {
    h.events = [];
    const state = await feeStateFor("a1", "ZAR");
    expect(state).toMatchObject({ owned: 0, free: true });
    expect(state.fee).toEqual({ code: "ZAR", amount: 650, label: "R650" });
  });

  it("says paid for an account that has made one already", async () => {
    h.events = [{ id: "e1" }];
    expect(await feeStateFor("a1")).toMatchObject({ owned: 1, free: false });
  });

  it("defaults to the currency a new event gets", async () => {
    h.events = [];
    expect((await feeStateFor("a1")).fee.code).toBe(DEFAULT_CURRENCY);
  });
});


describe("a comped account", () => {
  const before = process.env.JOLLIMO_COMP_ACCOUNTS;

  it("never pays, however many events it has, and says so rather than quoting a price", async () => {
    process.env.JOLLIMO_COMP_ACCOUNTS = "master@jollimo.test, sage@jollimo.test";
    try {
      h.events = [{ id: "e1" }, { id: "e2" }, { id: "e3" }];
      // Case and padding do not matter: an address is matched, never displayed.
      const mine = await feeStateFor("a1", undefined, "  Sage@Jollimo.test ");
      expect(mine.comped).toBe(true);
      expect(mine.free).toBe(true);

      // And it is a comp for two accounts, not for everybody.
      const theirs = await feeStateFor("a2", undefined, "someone@else.test");
      expect(theirs.comped).toBe(false);
      expect(theirs.free).toBe(false);
    } finally {
      process.env.JOLLIMO_COMP_ACCOUNTS = before;
    }
  });

  it("matches an account id as well as an address, and comps nobody when the list is empty", async () => {
    const { isComped } = await import("@/lib/fee");
    process.env.JOLLIMO_COMP_ACCOUNTS = "11111111-1111-4111-8111-111111111111";
    expect(isComped({ accountId: "11111111-1111-4111-8111-111111111111" })).toBe(true);
    expect(isComped({ email: "nobody@example.com" })).toBe(false);

    delete process.env.JOLLIMO_COMP_ACCOUNTS;
    expect(isComped({ email: "master@jollimo.test" })).toBe(false);
  });
});