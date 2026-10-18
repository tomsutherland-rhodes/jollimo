import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { feeFor } from "@/lib/fee";

// Taking the money: the smallest unit, the signature, and the record.
//
// Two of these are the kind of bug that costs real money — a hundredfold charge on a zero-decimal currency,
// and a webhook that believes anything — so the assertions are exact rather than approximate.

const h = vi.hoisted(() => ({
  event: null as Record<string, unknown> | null,
  updates: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    get: async () => h.event,
    update: async (_table: string, _id: string, patch: Record<string, unknown>) => {
      h.updates.push(patch);
      h.event = { ...h.event, ...patch };
      return h.event;
    },
  }),
  now: () => "2026-10-17T00:00:00.000Z",
}));

const { createCheckout, markEventPaid, paymentsReady, unitAmount, verifySignature, webhooksReady } = await import(
  "@/lib/payments"
);

const original = { ...process.env };

beforeEach(() => {
  h.event = { id: "e1", accountId: "a1", paidAt: null };
  h.updates.length = 0;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  vi.unstubAllGlobals();
});

afterEach(() => {
  process.env = { ...original };
  vi.unstubAllGlobals();
});

describe("the smallest currency unit", () => {
  it("multiplies by a hundred for a currency with cents", () => {
    expect(unitAmount(feeFor("SGD"))).toBe(5000);
    expect(unitAmount(feeFor("USD"))).toBe(3900);
    expect(unitAmount(feeFor("ZAR"))).toBe(65000);
  });

  it("does not for yen, because a yen has no hundredth", () => {
    // The bug this prevents charges ¥550,000 for a ¥5,500 event. It is the worst kind of bug: silent,
    // plausible, and only visible on somebody's statement.
    expect(unitAmount(feeFor("JPY"))).toBe(5500);
    expect(unitAmount({ code: "JPY", amount: 5500, label: "JP¥5,500" })).toBe(5500);
  });
});

describe("whether this deployment can charge", () => {
  it("says no without a key, and yes with one", () => {
    expect(paymentsReady()).toBe(false);
    expect(webhooksReady()).toBe(false);
    process.env.STRIPE_SECRET_KEY = "sk_test_1";
    expect(paymentsReady()).toBe(true);
    // A webhook needs BOTH: a key with no signing secret can take money and never learn that it did.
    expect(webhooksReady()).toBe(false);
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_1";
    expect(webhooksReady()).toBe(true);
  });
});

describe("starting a checkout", () => {
  const input = {
    eventId: "e1",
    fee: feeFor("ZAR"),
    email: "them@example.com",
    successUrl: "https://jollimo.com/e/e1?paid=1",
    cancelUrl: "https://jollimo.com/events",
  };

  it("refuses rather than inventing a session when there is no key", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await createCheckout(input)).toEqual({ ok: false, why: "not-configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the session Stripe expects, with the event riding on it", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_1";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "cs_1", url: "https://pay.stripe/cs_1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await createCheckout(input)).toEqual({ ok: true, id: "cs_1", url: "https://pay.stripe/cs_1" });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.stripe.com/v1/checkout/sessions");
    const body = new URLSearchParams(String(init.body));
    expect(body.get("mode")).toBe("payment");
    expect(body.get("client_reference_id")).toBe("e1");
    expect(body.get("metadata[event_id]")).toBe("e1");
    expect(body.get("customer_email")).toBe("them@example.com");
    expect(body.get("line_items[0][price_data][currency]")).toBe("zar");
    expect(body.get("line_items[0][price_data][unit_amount]")).toBe("65000");
    expect(body.get("line_items[0][quantity]")).toBe("1");
  });

  it("says Stripe refused, with the status and not the key", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_secret";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 401 })));

    const result = await createCheckout(input);
    expect(result).toEqual({ ok: false, why: "refused", detail: "Stripe answered 401" });
    expect(JSON.stringify(result)).not.toContain("sk_test_secret");
  });

  it("says so when Stripe cannot be reached", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_1";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("ENOTFOUND");
      }),
    );
    expect(await createCheckout(input)).toEqual({ ok: false, why: "failed", detail: "Stripe could not be reached" });
  });
});

describe("believing a webhook", () => {
  const secret = "whsec_test";
  const body = JSON.stringify({ type: "checkout.session.completed" });
  const stamp = 1_800_000_000;
  const signed = (t = stamp, payload = body) =>
    `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex")}`;

  it("accepts a signature it can reproduce", () => {
    expect(verifySignature(body, signed(), secret, 300, stamp)).toBe(true);
  });

  it("accepts when Stripe sends more than one signature, which it does while rotating", () => {
    const header = `t=${stamp},v1=${"0".repeat(64)},v1=${createHmac("sha256", secret)
      .update(`${stamp}.${body}`)
      .digest("hex")}`;
    expect(verifySignature(body, header, secret, 300, stamp)).toBe(true);
  });

  it("refuses a body that changed by one byte", () => {
    expect(verifySignature(body.replace("completed", "failed"), signed(), secret, 300, stamp)).toBe(false);
  });

  it("refuses a stale timestamp, because a valid signature replayed later is still an old event", () => {
    expect(verifySignature(body, signed(), secret, 300, stamp + 301)).toBe(false);
    expect(verifySignature(body, signed(), secret, 300, stamp + 299)).toBe(true);
  });

  it("refuses rubbish rather than throwing", () => {
    expect(verifySignature(body, null, secret)).toBe(false);
    expect(verifySignature(body, "nonsense", secret)).toBe(false);
    expect(verifySignature(body, "t=abc,v1=def", secret)).toBe(false);
    expect(verifySignature(body, signed(), "")).toBe(false);
  });
});

describe("recording that an event was paid for", () => {
  const paid = { eventId: "e1", sessionId: "cs_1", amount: 65000, currency: "zar" };

  it("marks it once, with what was charged", async () => {
    expect(await markEventPaid(paid)).toBe("paid");
    expect(h.updates.at(-1)).toMatchObject({
      paidAt: "2026-10-17T00:00:00.000Z",
      feeSession: "cs_1",
      feeCents: 65000,
      feeCurrency: "ZAR",
    });
  });

  it("is idempotent: a second delivery of the same session changes nothing", async () => {
    h.event = { id: "e1", paidAt: "2026-10-16T00:00:00.000Z" };
    expect(await markEventPaid(paid)).toBe("already");
    expect(h.updates).toEqual([]);
  });

  it("says so when the event has gone, rather than creating nothing and claiming success", async () => {
    h.event = null;
    expect(await markEventPaid(paid)).toBe("no-event");
  });
});
