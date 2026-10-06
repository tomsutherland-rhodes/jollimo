import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/store";
import { completeOrder } from "@/lib/ticketing";

// Back from Stripe with a ticket paid for.
//
// The webhook is the reliable way to hear about this, and it will usually arrive first, but this
// is what makes the guest's own trip work when the webhook is slow, misconfigured, or running on a
// machine with no public address at all. Both paths do the same idempotent thing: the second one
// to arrive finds the order paid and does nothing.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const orderId = url.searchParams.get("order") ?? "";
  // The token came from Stripe's success url, so it is this event's, but read it anyway rather
  // than trusting the path.
  const path = url.pathname.replace(/\/tickets\/returned$/, "");
  const store = await getStore();
  const event = path ? await store.findOne("events", { publicToken: path.split("/").pop() ?? "" }) : null;
  const back = event ? `/p/${event.publicToken}/tickets` : "/";

  const result = await completeOrder(orderId);
  if (result.ok) return NextResponse.redirect(new URL(`${back}?done=1`, url.origin));
  return NextResponse.redirect(new URL(`${back}?err=${encodeURIComponent(result.error ?? "That payment has not gone through")}`, url.origin));
}
