import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/store";
import { icsFor, icsFilename } from "@/lib/ics";
import { committeeEntries } from "@/lib/calendar";
import { liveSteps } from "@/lib/steps";
import { committeeName } from "@/lib/committee";

// The committee's calendar, as a file a calendar client can subscribe to.
//
// No session: a calendar client cannot sign in, so the address carries the token. That is also why
// this path is left out of the middleware, which would otherwise spend a round trip to Supabase on
// every poll for a session this request does not use. Change the token and the old address stops
// working, which is the whole point of it being a token.

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!token) return new NextResponse("Not found", { status: 404 });

  const store = await getStore();
  const event = await store.findOne("events", { calendarToken: token });
  if (!event) return new NextResponse("Not found", { status: 404 });

  const [steps, meetings, seats, runningOrder] = await Promise.all([
    store.list("steps", { eventId: event.id }).then(liveSteps),
    store.list("meetings", { eventId: event.id }),
    store.list("seats", { eventId: event.id }),
    store.list("running_order", { eventId: event.id }),
  ]);

  const body = icsFor(committeeEntries(event, steps, meetings, seats, runningOrder), {
    name: `${event.name} — ${committeeName(event)}, from Jollimo`,
  });

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${icsFilename(event.name)}"`,
      // A calendar client polls on its own schedule anyway. An hour is a courtesy to the database,
      // not a limit on freshness: the client decides when to come back.
      "Cache-Control": "public, max-age=600",
    },
  });
}
