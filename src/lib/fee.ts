import type { Account, Event } from "@/lib/types";
import { getStore, now } from "@/lib/store";
import { appUrl } from "@/lib/mail";
import { FEE_FLAT_SGD } from "@/lib/knowledge";

// The fee. Card on file before the trial starts. Charged at the milestone. Read-only if it fails.

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

async function stripe() {
  const Stripe = (await import("stripe")).default;
  return new Stripe(process.env.STRIPE_SECRET_KEY as string);
}

// Codes Tom gives out that waive the fee for one event. Comma separated in JOLLIMO_COMP_CODES. Case does not matter.
export function compCodes(): string[] {
  return (process.env.JOLLIMO_COMP_CODES ?? "")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
}

export function isCompCode(code: string): boolean {
  const c = code.trim().toUpperCase();
  return Boolean(c) && compCodes().includes(c);
}

export function hasCard(account: Account): boolean {
  if (!stripeConfigured()) return true; // nothing to charge on your own machine
  return Boolean(account.stripeCustomerId && account.stripePaymentMethodId);
}

// Sends Joe to Stripe to put a card on file. Returns the URL to send him to.
export async function cardSetupUrl(account: Account, returnTo: string): Promise<string> {
  const s = await stripe();
  const store = await getStore();
  let customerId = account.stripeCustomerId;
  if (!customerId) {
    const c = await s.customers.create({ email: account.email, name: account.name });
    customerId = c.id;
    await store.update("accounts", account.id, { stripeCustomerId: customerId });
  }
  const session = await s.checkout.sessions.create({
    mode: "setup",
    customer: customerId,
    payment_method_types: ["card"],
    success_url: `${appUrl()}/billing/return?session_id={CHECKOUT_SESSION_ID}&to=${encodeURIComponent(returnTo)}`,
    cancel_url: `${appUrl()}${returnTo}`,
  });
  return session.url as string;
}

// Back from Stripe. Save the card.
export async function finishCardSetup(account: Account, checkoutSessionId: string): Promise<boolean> {
  const s = await stripe();
  const store = await getStore();
  const session = await s.checkout.sessions.retrieve(checkoutSessionId, { expand: ["setup_intent"] });
  const si = session.setup_intent;
  const pm = si && typeof si !== "string" ? si.payment_method : null;
  const pmId = typeof pm === "string" ? pm : pm?.id;
  if (!pmId) return false;
  await store.update("accounts", account.id, { stripePaymentMethodId: pmId, stripeCustomerId: (session.customer as string) ?? account.stripeCustomerId });
  return true;
}

// The milestone has been reached. Charge the fee. On failure the event goes read-only at once.
export async function chargeFee(event: Event): Promise<{ ok: boolean; reason?: string }> {
  const store = await getStore();
  const fee = await store.findOne("fees", { eventId: event.id });
  if (!fee || fee.status === "charged" || fee.status === "waived" || event.comped) return { ok: true };
  const account = await store.get("accounts", event.accountId);
  if (!account) return { ok: false, reason: "No account" };

  // Charge today's price, not whatever the row was stamped with when the event was created.
  // Once charged the row is a record of what was agreed, so it gets written back to match.
  const amount = FEE_FLAT_SGD;

  if (!stripeConfigured()) {
    return { ok: false, reason: "Stripe not configured" };
  }

  if (!account.stripeCustomerId || !account.stripePaymentMethodId) {
    await store.update("fees", fee.id, { status: "failed", failure: "No card on file" });
    await store.update("events", event.id, { trialState: "read_only" });
    return { ok: false, reason: "No card on file" };
  }

  try {
    const s = await stripe();
    // An idempotency key, so a double-press of Go live cannot charge twice: two clicks inside the
    // same minute carry the same key and Stripe returns the first result instead of taking the
    // money again. The minute is what makes this work both ways — it collapses a double click, and
    // it still lets a genuine later attempt through, when somebody has fixed the card and pressed
    // try again. Stripe remembers a key for 24 hours.
    const bucket = Math.floor(Date.now() / 60000);
    const pi = await s.paymentIntents.create(
      {
        amount: Math.round(amount * 100),
        currency: "sgd",
        customer: account.stripeCustomerId,
        payment_method: account.stripePaymentMethodId,
        off_session: true,
        confirm: true,
        description: `Jollimo event fee, ${event.name}`,
        metadata: { eventId: event.id, feeId: fee.id },
      },
      { idempotencyKey: `fee-${fee.id}-${bucket}` },
    );
    if (pi.status === "succeeded") {
      await store.update("fees", fee.id, { amount, status: "charged", chargedAt: now(), stripePaymentIntentId: pi.id, failure: null });
      await store.update("events", event.id, { trialState: "paid" });
      await markFeeLine(event.id);
      return { ok: true };
    }
    await store.update("fees", fee.id, { status: "failed", stripePaymentIntentId: pi.id, failure: `Payment ${pi.status}` });
    await store.update("events", event.id, { trialState: "read_only" });
    return { ok: false, reason: `Payment ${pi.status}` };
  } catch (e) {
    const reason = e instanceof Error ? e.message : "Card declined";
    await store.update("fees", fee.id, { status: "failed", failure: reason });
    await store.update("events", event.id, { trialState: "read_only" });
    return { ok: false, reason };
  }
}

export async function markFeeLine(eventId: string) {
  const store = await getStore();
  const line = await store.findOne("money_lines", { eventId, isFee: true });
  if (line) await store.update("money_lines", line.id, { spent: line.budget, promised: line.budget });
}

// Joe fixed his card. Try again.
export async function retryFee(event: Event): Promise<{ ok: boolean; reason?: string }> {
  const store = await getStore();
  const fee = await store.findOne("fees", { eventId: event.id });
  // A waived fee stays waived. This used to write "agreed" over it, so a comped event's row read
  // as a fee that would never be charged. No money moved either way, because chargeFee returns
  // early on a comped event: the status was the only thing wrong, and the report reads it.
  const waived = fee?.status === "waived" || event.comped;
  if (fee && !waived) await store.update("fees", fee.id, { status: "agreed", failure: null });
  await store.update("events", event.id, { trialState: "trial" });
  return chargeFee({ ...event, trialState: "trial" });
}
