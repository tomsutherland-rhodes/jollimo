import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { getCurrentUser } from "@/lib/supabase/server";
import { appUrl } from "@/lib/env";

export const runtime = "nodejs";

export async function POST() {
  const stripe = getStripe();
  if (!stripe) {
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
  if (!account?.stripe_customer_id) {
    return NextResponse.json({ error: "No billing account yet. Start a subscription first." }, { status: 400 });
  }
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: account.stripe_customer_id,
      return_url: `${appUrl()}/billing`,
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not open the billing portal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
