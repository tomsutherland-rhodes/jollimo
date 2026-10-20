import { openEvent } from "@/lib/events";
import { tripFor } from "@/lib/planner/fromEvent";
import { calendarEntries, toIcs } from "@/lib/planner/ics";

// The plan as a calendar file.
//
// A DOWNLOAD RATHER THAN A PAGE, because that is what an .ics is for: the browser hands it to Apple
// Calendar, Google Calendar, Outlook or whatever answers text/calendar, and the person sees the event
// with its days and its timed things already in it. A link, so it works with the scripts off.
//
// Behind the session like every other page: an event is somebody's plan, and a calendar of it is the
// same plan in another shape.

/** A name a filesystem will accept, because the event's name is whatever somebody typed. */
function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "event"
  );
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Sends an anonymous visitor to the login and a stranger to their own events — the same door the
  // pages behind here use.
  const { event } = await openEvent(id);

  const trip = tripFor(event);
  const entries = calendarEntries(trip);
  const body = toIcs(entries, trip.name);

  return new Response(body, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${slug(trip.name)}.ics"`,
      "cache-control": "no-store",
    },
  });
}
