import type { Account, Event, FeeTier } from "@/lib/types";
import { getStore, now } from "@/lib/store";
import { appUrl } from "@/lib/mail";
import { FEE_TIERS, feeAmountSgd, tierFor } from "@/lib/knowledge";

// The fee. Card on file before the trial starts. Charged at the milestone. Read-only if it fails.

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

// Stripe carries one Product with one Price per tier. `npm run stripe:prices` creates them and
// prints the ids; they go in the environment. Without them the tier amount is charged directly,
// which is the same number, so a missing id is a bookkeeping gap and not a wrong charge.
const PRICE_ENV: Record<FeeTier, string> = {
  small: "STRIPE_PRICE_SMALL",
  medium: "STRIPE_PRICE_MEDIUM",
  large: "STRIPE_PRICE_LARGE",
};

export function priceEnvVar(tier: FeeTier): string {
  return PRICE_ENV[tier];
}

/** The Stripe Price for a tier, or null when the environment does not name one. */
export function priceIdFor(tier: FeeTier): string | null {
  return process.env[PRICE_ENV[tier]]?.trim() || null;
}

/** True when every tier has a Price id, so Stripe is the one holding the prices. */
export function allPricesConfigured(): boolean {
  return FEE_TIERS.every((t) => Boolean(priceIdFor(t.tier)));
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

  // The tier was decided when the event was stamped and does not move with the headcount.
  // The amount inside the tier is today's price, not whatever the row was stamped with, so a
  // price change applies to events that have agreed but not yet been charged. Once charged the
  // row is a record of what was agreed, so it gets written back to match.
  const tier: FeeTier = fee.tier ?? tierFor(event.headcount);
  const amount = feeAmountSgd(tier);
  const priceId = priceIdFor(tier);

  if (!stripeConfigured()) {
    await store.update("fees", fee.id, { tier, amount, status: "charged", chargedAt: now(), failure: null });
    await store.update("events", event.id, { trialState: "paid" });
    await markFeeLine(event.id);
    return { ok: true };
  }

  if (!account.stripeCustomerId || !account.stripePaymentMethodId) {
    await store.update("fees", fee.id, { status: "failed", failure: "No card on file" });
    await store.update("events", event.id, { trialState: "read_only" });
    return { ok: false, reason: "No card on file" };
  }

  try {
    const s = await stripe();
    // A Price carries its own amount and currency, so the two are mutually exclusive. Prefer the
    // Price when the environment names one; otherwise charge the tier amount directly.
    const pi = await s.paymentIntents.create({
      ...(priceId
        ? { price: priceId }
        : { amount: Math.round(amount * 100), currency: "sgd" }),
      customer: account.stripeCustomerId,
      payment_method: account.stripePaymentMethodId,
      off_session: true,
      confirm: true,
      description: `Jollimo event fee, ${event.name}`,
      metadata: { eventId: event.id, feeId: fee.id, tier, priceId: priceId ?? "amount" },
    });
    if (pi.status === "succeeded") {
      await store.update("fees", fee.id, { tier, amount, status: "charged", chargedAt: now(), stripePaymentIntentId: pi.id, failure: null });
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

async function markFeeLine(eventId: string) {
  const store = await getStore();
  const line = await store.findOne("money_lines", { eventId, isFee: true });
  if (line) await store.update("money_lines", line.id, { spent: line.budget, promised: line.budget });
}

// Joe fixed his card. Try again.
export async function retryFee(event: Event): Promise<{ ok: boolean; reason?: string }> {
  const store = await getStore();
  const fee = await store.findOne("fees", { eventId: event.id });
  // A comped event's fee is waived, not agreed. chargeFee short-circuits on it either way, so
  // rewriting the status here would only make the row lie about a fee that will never be charged.
  if (fee && !event.comped && fee.status !== "waived") {
    await store.update("fees", fee.id, { status: "agreed", failure: null });
  }
  await store.update("events", event.id, { trialState: "trial" });
  return chargeFee({ ...event, trialState: "trial" });
}
