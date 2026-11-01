import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET() {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) {
    return NextResponse.json({ error: "Cloud billing is not configured." }, { status: 503 });
  }
  const { data, error } = await supabase
    .from("billing_accounts")
    .select("plan,status,current_period_end,stripe_customer_id")
    .eq("owner_id", user.id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    plan: data?.plan ?? "free",
    status: data?.status ?? "inactive",
    currentPeriodEnd: data?.current_period_end ?? null,
    hasCustomer: Boolean(data?.stripe_customer_id),
  });
}
