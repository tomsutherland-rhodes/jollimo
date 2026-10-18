import { describe, expect, it, vi } from "vitest";

// The pricing rule, on its own.
//
// First event free; every one after it paid up front, per event. These are the assertions that keep the
// rule true while the charging is still to come — and the ones that will catch it changing by accident,
// because a free-tier boundary that moves quietly is a business model changing quietly.

const h = vi.hoisted(() => ({ events: [] as unknown[] }));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    list: async () => h.events,
  }),
}));

const { EVENT_FEE_CENTS, EVENT_FEE_CURRENCY, feeLabel, feeStateFor, nextEventIsFree } = await import("@/lib/fee");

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

describe("the fee as words", () => {
  it("is a number and the currency it is charged in", () => {
    expect(EVENT_FEE_CENTS).toBeGreaterThan(0);
    expect(EVENT_FEE_CURRENCY).toMatch(/^[A-Z]{3}$/);
    expect(feeLabel()).toBe(`${EVENT_FEE_CURRENCY} ${EVENT_FEE_CENTS / 100}`);
  });
});

describe("where an account stands", () => {
  it("says free for an account with no events", async () => {
    h.events = [];
    expect(await feeStateFor("a1")).toEqual({ owned: 0, free: true, label: feeLabel() });
  });

  it("says paid for an account that has made one already", async () => {
    h.events = [{ id: "e1" }];
    expect(await feeStateFor("a1")).toMatchObject({ owned: 1, free: false });
  });
});

describe("the fee is a setting", () => {
  it("takes the amount and the currency from the environment", async () => {
    vi.resetModules();
    process.env.EVENT_FEE_CENTS = "12500";
    process.env.EVENT_FEE_CURRENCY = "usd";
    try {
      const env = await import("@/lib/fee");
      expect(env.EVENT_FEE_CENTS).toBe(12500);
      expect(env.EVENT_FEE_CURRENCY).toBe("USD");
      expect(env.feeLabel()).toBe("USD 125");
    } finally {
      delete process.env.EVENT_FEE_CENTS;
      delete process.env.EVENT_FEE_CURRENCY;
      vi.resetModules();
    }
  });

  it("shows the pennies when there are any", async () => {
    vi.resetModules();
    process.env.EVENT_FEE_CENTS = "4950";
    try {
      const env = await import("@/lib/fee");
      expect(env.feeLabel()).toBe("SGD 49.50");
    } finally {
      delete process.env.EVENT_FEE_CENTS;
      vi.resetModules();
    }
  });
});
