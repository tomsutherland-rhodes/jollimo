import { markEventPaid, verifySignature, webhooksReady } from "@/lib/payments";

// Stripe's webhook: the only place in the app that is TOLD a payment happened.
//
// Which is why it is the only place that marks an event paid. The success URL a person is redirected to
// after paying proves nothing on its own — a browser can visit any URL — so the redirect shows the event
// and lets this say whether money arrived.
//
// The body is read as TEXT, never as JSON-then-re-serialised: the signature covers the exact bytes Stripe
// sent, and a round-trip through JSON.stringify changes key order and whitespace and fails to verify.

export async function POST(req: Request): Promise<Response> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  // Refused rather than accepted-and-ignored: an endpoint that takes unsigned events is an endpoint that
  // will one day mark every event paid for free.
  if (!webhooksReady() || !secret) return new Response("not configured", { status: 503 });

  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("stripe-signature"), secret)) {
    return new Response("bad signature", { status: 400 });
  }

  let payload: { type?: string; data?: { object?: Record<string, unknown> } };
  try {
    payload = JSON.parse(raw) as typeof payload;
  } catch {
    return new Response("bad json", { status: 400 });
  }

  const type = payload.type ?? "";
  // Asynchronous payment methods settle later, so both count. Everything else is acknowledged and
  // ignored: an event type this app does not subscribe to is not a failure, and a non-2xx makes Stripe
  // retry it for days.
  if (type !== "checkout.session.completed" && type !== "checkout.session.async_payment_succeeded") {
    return Response.json({ received: true, ignored: type });
  }

  const session = payload.data?.object ?? {};
  const metadata = (session.metadata ?? {}) as Record<string, string>;
  const eventId = metadata.event_id ?? (typeof session.client_reference_id === "string" ? session.client_reference_id : "");
  if (!eventId) return Response.json({ received: true, ignored: "no event id" });

  const result = await markEventPaid({
    eventId,
    sessionId: String(session.id ?? ""),
    amount: Number(session.amount_total ?? 0),
    currency: String(session.currency ?? ""),
  });

  return Response.json({ received: true, result });
}
