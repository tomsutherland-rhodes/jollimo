import { NextResponse } from "next/server";
import { storeMode } from "@/lib/store";

export const dynamic = "force-dynamic";

// Put the development store back the way it started.
//
// Only there when the store is the in-memory one: a production build answers 404, because there is
// nothing to reset and no reason for this route to exist. The browser tests call it before each test,
// so that the block one test moved is not the position the next test starts from.

export async function POST(req: Request) {
  if (storeMode() !== "memory") {
    return new NextResponse("Not found", { status: 404 });
  }

  // Imported here rather than at the top so the fixture and the store it seeds stay out of any bundle
  // that is not the development one.
  const { emptyMemoryStore, resetMemoryStore } = await import("@/lib/store/memory");
  // ?empty=1 wipes rather than reseeds: the fixture always has an event, so this is the only way to
  // meet the app with nothing in it — which is how every new person meets it.
  const empty = new URL(req.url).searchParams.get("empty") === "1";
  if (empty) emptyMemoryStore();
  else resetMemoryStore();

  return NextResponse.json({ reset: true, empty });
}
