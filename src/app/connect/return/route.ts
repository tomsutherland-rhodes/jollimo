import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { refreshConnectAccount } from "@/lib/connect";

// Back from Stripe's onboarding.
//
// Stripe does not tell us on the way back whether they finished — only that they stopped. So we
// ask, write down the answer, and let the page they came from say what it means. The webhook does
// the same thing when Stripe finishes with them later.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const to = url.searchParams.get("to") ?? "";
  // Only ever back into the site, never off it: this url is reachable by anyone.
  const safe = to.startsWith("/") && !to.startsWith("//") ? to : "/";

  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", url.origin));

  // The onboarding link had expired, so they never got to Stripe. The page has a button that makes
  // a fresh one.
  if (url.searchParams.get("again")) return NextResponse.redirect(new URL(safe, url.origin));

  await refreshConnectAccount(session.account);
  return NextResponse.redirect(new URL(safe, url.origin));
}
