import { NextResponse } from "next/server";
import { getStripe, stripePriceId } from "@/lib/stripe";
import { getCurrentUser } from "@/lib/supabase/server";
import { appUrl } from "@/lib/env";

export const runtime = "nodejs";

export async function POST() {
  const stripe = getStripe();
  const price = stripePriceId();
  if (!stripe || !price) {
    return NextResponse.json({ error: "Stripe is not configured." }, { status: 503 });
  }
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Sign in to manage billing.", signIn: "/signin?next=/billing" }, { status: 401 });
  }
  const { data: account } = await supabase
    .from("billing_accounts")
    .select("stripe_customer_id")
    .eq("owner_id", user.id)
    .maybeSingle();
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: account?.stripe_customer_id ?? undefined,
      customer_email: account?.stripe_customer_id ? undefined : user.email ?? undefined,
      client_reference_id: user.id,
      line_items: [{ price, quantity: 1 }],
      allow_promotion_codes: true,
      metadata: { user_id: user.id, product: "jollimo" },
      success_url: `${appUrl()}/billing?checkout=success`,
      cancel_url: `${appUrl()}/billing?checkout=cancelled`,
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start checkout.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
