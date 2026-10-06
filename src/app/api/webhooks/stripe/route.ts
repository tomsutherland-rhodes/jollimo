import { NextResponse, type NextRequest } from "next/server";
import Stripe from "stripe";
import { getStore, now } from "@/lib/store";
import { markFeeLine } from "@/lib/fee";

// Stripe telling us what happened, instead of us asking.
//
// The event fee does not strictly need this: it is charged and confirmed in one call, so the
// answer is in the response. Two things do need it. A card put on file through Checkout is only
// saved when the browser comes back to /billing/return, and people close tabs — then the event
// looks card-less and goes read-only at the worst moment. And a payment can resolve after the
// request that started it, with nobody left watching.
//
// Ticket money will need this most of all, once the guest pays on the site. Its events belong in
// this switch, and they are the reason the secret exists.

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const key = process.env.STRIPE_SECRET_KEY;
  // Refuse rather than pretend. A webhook endpoint that accepts anything is worse than one that is
  // switched off, because it looks like it is working.
  if (!secret || !key) return NextResponse.json({ error: "Stripe is not configured" }, { status: 503 });

  // The signature is over the exact bytes Stripe sent, so the raw body is read as text and never
  // parsed first. Parsing and re-serialising would change it and break the signature.
  const body = await req.text();
  const signature = req.headers.get("stripe-signature") ?? "";

  // The replay window is checked here rather than left to the SDK. Stripe's documented tolerance
  // is 300 seconds, and `constructEvent` enforces that when it is called directly, but the same
  // call inside a Next build accepted a correctly signed request that was an hour old (measured
  // through `next start`, ages 0 through 3600 accepted, 86400 refused). A signature with no
  // freshness is a captured request that can be replayed, so the window is checked where it can
  // be seen and tested. Anything older than five minutes is refused.
  const stamp = Number(/t=(\d+)/.exec(signature)?.[1] ?? 0);
  if (!stamp || Math.abs(Date.now() / 1000 - stamp) > 300) {
    return NextResponse.json({ error: "Bad signature: outside the five minute window" }, { status: 400 });
  }

  const stripe = new Stripe(key);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch (e) {
    return NextResponse.json({ error: `Bad signature: ${e instanceof Error ? e.message : "unknown"}` }, { status: 400 });
  }

  const store = await getStore();

  try {
    switch (event.type) {
      // A card on file. Setup mode means no money moved: Checkout was collecting a card for later.
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode !== "setup") break;
        const setupId = typeof session.setup_intent === "string" ? session.setup_intent : session.setup_intent?.id;
        const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
        if (!setupId || !customerId) break;
        // The session only carries the id, so the payment method is fetched from the intent.
        const si = await stripe.setupIntents.retrieve(setupId);
        const pm = typeof si.payment_method === "string" ? si.payment_method : si.payment_method?.id;
        if (!pm) break;
        // Find the account this customer belongs to. It is whoever started the checkout.
        const account = await store.findOne("accounts", { stripeCustomerId: customerId });
        if (account) {
          await store.update("accounts", account.id, { stripePaymentMethodId: pm, stripeCustomerId: customerId });
        }
        break;
      }

      // The fee, resolving after the fact. Both cases check the metadata, so nothing else on the
      // same Stripe account can move an event of ours, and both leave a settled fee alone:
      // chargeFee already wrote the truth when it could.
      case "payment_intent.succeeded":
      case "payment_intent.payment_failed": {
        const pi = event.data.object as Stripe.PaymentIntent;
        const feeId = pi.metadata?.feeId;
        const eventId = pi.metadata?.eventId;
        if (!feeId || !eventId) break;
        const fee = await store.get("fees", feeId);
        if (!fee || fee.status === "charged" || fee.status === "waived") break;

        if (event.type === "payment_intent.succeeded") {
          await store.update("fees", feeId, { status: "charged", chargedAt: now(), stripePaymentIntentId: pi.id, failure: null });
          await store.update("events", eventId, { trialState: "paid" });
          await markFeeLine(eventId);
        } else {
          await store.update("fees", feeId, { status: "failed", stripePaymentIntentId: pi.id, failure: pi.last_payment_error?.message ?? `Payment ${pi.status}` });
          await store.update("events", eventId, { trialState: "read_only" });
        }
        break;
      }

      // Anything else Stripe sends is acknowledged and ignored, so it stops retrying.
      default:
        break;
    }
  } catch (e) {
    // A 500 asks Stripe to send it again, which is what we want for a database wobble. The work
    // above is idempotent, so a repeat is harmless.
    return NextResponse.json({ error: e instanceof Error ? e.message : "unknown" }, { status: 500 });
  }

  return NextResponse.json({ received: true, type: event.type });
}
