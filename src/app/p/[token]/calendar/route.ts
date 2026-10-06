import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/store";
import { icsFor, icsFilename } from "@/lib/ics";
import { eventEntry } from "@/lib/calendar";

// A guest's calendar: the day itself and nothing else.
//
// The committee's calendar has the internal deadlines and the meetings on it, and its own token.
// This one hangs off the public page's token, because a guest already has that and should not be
// handed anything else.
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = await getStore();
  const event = await store.findOne("events", { publicToken: token });
  if (!event) return new NextResponse("Not found", { status: 404 });

  const body = icsFor([eventEntry(event)], { name: `${event.name}, from Jollimo` });

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${icsFilename(event.name)}"`,
      "Cache-Control": "public, max-age=600",
    },
  });
}
