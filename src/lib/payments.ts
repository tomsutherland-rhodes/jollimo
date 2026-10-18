import { createHmac, timingSafeEqual } from "node:crypto";
import type { Fee } from "./fee";
import { getStore, now } from "./store";

// Taking the money, and knowing that it was taken.
//
// The app has been ready to say what an event costs since the fee landed; this is the part that can charge
// it. It is written so that the ONLY missing thing is keys: the moment STRIPE_SECRET_KEY and
// STRIPE_WEBHOOK_SECRET are set, checkout works, and the webhook marks the event paid.
//
// NO SDK. A Checkout Session is one form-encoded POST and a webhook is one HMAC; adding Stripe's client
// library to a Next app for those two things would be a dependency that can break a server component's
// render for a reason nobody here can fix. The two shapes are small and stable, and they are written down
// in this file.
//
// THE WEBHOOK IS THE TRUTH, not the redirect. A person who pays is sent back to a success URL, but a person
// who closes the tab after paying is still a person who paid — so the event is marked from the webhook, and
// the success page only ever says "we are waiting for confirmation" until it is.

const STRIPE_API = "https://api.stripe.com/v1";

/**
 * Currencies whose smallest unit IS the unit — no hundredths.
 *
 * Stripe calls this the "smallest currency unit", and for these it is 1 rather than 0.01, so a ¥5,500
 * event is 5500 and not 550000. Getting this wrong charges somebody a hundred times the price, which is
 * the worst bug a payment integration can have, so the list is explicit and the test is exact.
 */
const ZERO_DECIMAL = new Set(["JPY", "KRW", "VND", "CLP", "ISK", "XAF", "XOF"]);

/** Whether this deployment can charge anything. */
export function paymentsReady(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

/** Whether a webhook can be believed. Separate from the above: a deploy can have one and not the other. */
export function webhooksReady(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

/** A fee as the provider wants it: the smallest currency unit, as a whole number. */
export function unitAmount(fee: Fee): number {
  return ZERO_DECIMAL.has(fee.code) ? Math.round(fee.amount) : Math.round(fee.amount * 100);
}

export type CheckoutResult =
  | { ok: true; url: string; id: string }
  | { ok: false; why: "not-configured" | "refused" | "failed"; detail?: string };

/**
 * A Checkout Session for one event, and its URL.
 *
 * `client_reference_id` and the metadata carry the event id, which is how the webhook knows what was paid
 * for: the session is the only thing Stripe hands back, so the id has to ride on it.
 */
export async function createCheckout(input: {
  eventId: string;
  fee: Fee;
  email: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<CheckoutResult> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return { ok: false, why: "not-configured" };

  const body = new URLSearchParams();
  body.set("mode", "payment");
  body.set("success_url", input.successUrl);
  body.set("cancel_url", input.cancelUrl);
  body.set("client_reference_id", input.eventId);
  body.set("customer_email", input.email);
  body.set("metadata[event_id]", input.eventId);
  body.set("metadata[fee_amount]", String(input.fee.amount));
  body.set("metadata[fee_currency]", input.fee.code);
  body.set("line_items[0][quantity]", "1");
  body.set("line_items[0][price_data][currency]", input.fee.code.toLowerCase());
  body.set("line_items[0][price_data][unit_amount]", String(unitAmount(input.fee)));
  body.set("line_items[0][price_data][product_data][name]", "A Jollimo event");
  body.set(
    "line_items[0][price_data][product_data][description]",
    "One event, planned and invited, with no limit on the people on it.",
  );

  try {
    const res = await fetch(`${STRIPE_API}/checkout/sessions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body,
    });

    if (!res.ok) return { ok: false, why: "refused", detail: `Stripe answered ${res.status}` };

    const session = (await res.json()) as { id?: string; url?: string };
    if (!session.id || !session.url) return { ok: false, why: "failed", detail: "no session came back" };
    return { ok: true, id: session.id, url: session.url };
  } catch {
    return { ok: false, why: "failed", detail: "Stripe could not be reached" };
  }
}

/**
 * Whether a webhook really came from Stripe, and recently.
 *
 * The header is `t=<seconds>,v1=<signature>` and the signature is an HMAC of `<t>.<raw body>` — the raw
 * body, byte for byte, which is why the route reads text and never a parsed object. A stale timestamp is
 * refused as well as a bad signature: a correct signature replayed a week later is still an old event.
 */
export function verifySignature(
  rawBody: string,
  header: string | null,
  secret: string,
  toleranceSeconds = 300,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!header || !secret) return false;

  const parts = header.split(",").reduce<Record<string, string[]>>((all, piece) => {
    const [key, value] = piece.split("=");
    if (!key || !value) return all;
    (all[key.trim()] ??= []).push(value.trim());
    return all;
  }, {});

  const stamp = Number(parts.t?.[0] ?? 0);
  const signatures = parts.v1 ?? [];
  if (!Number.isFinite(stamp) || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - stamp) > toleranceSeconds) return false;

  const expected = Buffer.from(createHmac("sha256", secret).update(`${stamp}.${rawBody}`).digest("hex"), "utf8");

  return signatures.some((signature) => {
    const given = Buffer.from(signature, "utf8");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/**
 * Record that an event was paid for.
 *
 * Idempotent, because Stripe retries a webhook it did not get a 2xx for and because the same session can
 * arrive twice. An event already marked paid is LEFT as it was rather than being re-stamped: the first
 * payment is the fact, and a second delivery is the same fact again.
 *
 * `fee_cents` is in the smallest unit, matching what Stripe was asked for.
 */
export async function markEventPaid(input: {
  eventId: string;
  sessionId: string;
  amount: number;
  currency: string;
}): Promise<"paid" | "already" | "no-event"> {
  const store = await getStore();
  const row = await store.get("events", input.eventId);
  if (!row) return "no-event";

  if (row.paidAt) return "already";

  await store.update("events", input.eventId, {
    paidAt: now(),
    feeSession: input.sessionId,
    feeCents: Math.round(input.amount),
    feeCurrency: input.currency.toUpperCase(),
  });

  return "paid";
}

/** Whether this event has been paid for. Absent means unpaid, which is every event before the migration. */
export function eventIsPaid(event: { paidAt?: string | null }): boolean {
  return Boolean(event.paidAt);
}
