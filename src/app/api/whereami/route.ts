import { NextResponse } from "next/server";
import { appUrl, emailRedirectUrl } from "@/lib/url";

export const dynamic = "force-dynamic";

// Where this deployment thinks it lives.
//
// Every sign-in link the app emails is built from that address, and when it is wrong the failure is
// silent: the app works perfectly for whoever is looking at it, and every link is dead. There is no
// way to see it from the outside — which cost real time more than once — so it is a page now.
//
// Everything here is public. It is the address of the site you are already reading it from, and
// whether a handful of environment variables are set. No keys, no values that are not already in the
// page you are looking at.
export async function GET() {
  return NextResponse.json(
    {
      appUrl: appUrl(),
      signInLinkComesBackTo: emailRedirectUrl(),
      resolvedFrom: {
        NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? null,
        VERCEL: process.env.VERCEL ?? null,
        VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL ?? null,
        VERCEL_URL: process.env.VERCEL_URL ?? null,
      },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
