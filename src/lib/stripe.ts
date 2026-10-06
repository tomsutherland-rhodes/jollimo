import Stripe from "stripe";

// One place that knows how to talk to Stripe. Everything else asks it, so there is one answer to
// "is Stripe configured", one client, and one place to change the API version or add a timeout.

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

let client: Stripe | null = null;

export function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  if (!client) client = new Stripe(key);
  return client;
}
