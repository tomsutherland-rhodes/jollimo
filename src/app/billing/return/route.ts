import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { finishCardSetup } from "@/lib/fee";

// Back from Stripe with a card on file.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("session_id");
  const to = url.searchParams.get("to") ?? "/";
  const session = await getSession();
  if (session && sessionId) {
    try {
      await finishCardSetup(session.account, sessionId);
    } catch {
      // Joe will be asked again the next time it matters.
    }
  }
  return NextResponse.redirect(new URL(to, url.origin));
}
