import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The webhook endpoint, called the way Stripe calls it.
//
// This is the only route in the app that changes money-related state, so what is held to is: it refuses
// anything it cannot prove came from Stripe, it survives an event type it does not know, and it marks the
// event PAID rather than the person's browser saying so.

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

const { POST } = await import("@/app/api/stripe/webhook/route");

const SECRET = "whsec_test";

/** A request Stripe would send, signed the way it signs. */
function deliver(payload: unknown, options: { signed?: boolean; secret?: string } = {}) {
  const body = JSON.stringify(payload);
  const stamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", options.secret ?? SECRET).update(`${stamp}.${body}`).digest("hex");

  return new Request("https://jollimo.com/api/stripe/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(options.signed === false ? {} : { "stripe-signature": `t=${stamp},v1=${signature}` }),
    },
    body,
  });
}

const session = (overrides: Record<string, unknown> = {}) => ({
  type: "checkout.session.completed",
  data: {
    object: {
      id: "cs_1",
      amount_total: 65000,
      currency: "zar",
      client_reference_id: "e1",
      metadata: { event_id: "e1", fee_amount: "650", fee_currency: "ZAR" },
      ...overrides,
    },
  },
});

beforeEach(() => {
  h.event = { id: "e1", accountId: "a1", paidAt: null };
  h.updates.length = 0;
  process.env.STRIPE_SECRET_KEY = "sk_test_1";
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
});

afterEach(() => {
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
});

describe("the Stripe webhook", () => {
  it("refuses to run at all without a signing secret, rather than trusting what arrives", async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    const res = await POST(deliver(session()));
    expect(res.status).toBe(503);
    expect(h.updates).toEqual([]);
  });

  it("refuses an unsigned request", async () => {
    const res = await POST(deliver(session(), { signed: false }));
    expect(res.status).toBe(400);
    expect(h.updates).toEqual([]);
  });

  it("refuses a request signed with the wrong secret", async () => {
    const res = await POST(deliver(session(), { secret: "whsec_not_ours" }));
    expect(res.status).toBe(400);
    expect(h.updates).toEqual([]);
  });

  it("marks the event paid when Stripe says the session completed", async () => {
    const res = await POST(deliver(session()));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ received: true, result: "paid" });
    expect(h.updates.at(-1)).toMatchObject({ feeSession: "cs_1", feeCents: 65000, feeCurrency: "ZAR" });
  });

  it("treats a second delivery as the same fact, not as a second payment", async () => {
    await POST(deliver(session()));
    const again = await POST(deliver(session()));
    expect(await again.json()).toMatchObject({ result: "already" });
    expect(h.updates).toHaveLength(1);
  });

  it("accepts a later settlement, because some payment methods finish after the redirect", async () => {
    const res = await POST(deliver(session({ type: "checkout.session.async_payment_succeeded" })));
    expect(res.status).toBe(200);
    expect(h.updates).toHaveLength(1);
  });

  it("acknowledges an event type it does not handle, because a non-2xx makes Stripe retry for days", async () => {
    const res = await POST(deliver({ type: "customer.created", data: { object: { id: "cus_1" } } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ received: true, ignored: "customer.created" });
    expect(h.updates).toEqual([]);
  });

  it("acknowledges a session that names no event rather than failing forever", async () => {
    const res = await POST(deliver(session({ client_reference_id: "", metadata: {} })));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ignored: "no event id" });
    expect(h.updates).toEqual([]);
  });
});
