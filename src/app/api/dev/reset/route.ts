import { NextResponse } from "next/server";
import { storeMode } from "@/lib/store";

export const dynamic = "force-dynamic";

// Put the development store back the way it started.
//
// Only there when the store is the in-memory one: a production build answers 404, because there is
// nothing to reset and no reason for this route to exist. The browser tests call it before each test,
// so that the block one test moved is not the position the next test starts from.

export async function POST() {
  if (storeMode() !== "memory") {
    return new NextResponse("Not found", { status: 404 });
  }

  // Imported here rather than at the top so the fixture and the store it seeds stay out of any bundle
  // that is not the development one.
  const { resetMemoryStore } = await import("@/lib/store/memory");
  resetMemoryStore();

  return NextResponse.json({ reset: true });
}
