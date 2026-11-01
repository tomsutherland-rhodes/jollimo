import { NextResponse } from "next/server";
import { resendConfigured, stripeConfigured, supabaseConfigured } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    ok: true,
    mode: supabaseConfigured ? "cloud" : "local-demo",
    integrations: {
      supabase: supabaseConfigured,
      stripe: stripeConfigured,
      resend: resendConfigured,
    },
    region: "sin1",
  });
}
