import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";

// Called by the draggable banner to save a new focus position.
// POST /api/header-focus with { eventId, focus }

export async function POST(req: Request) {
  try {
    const { eventId, focus } = await req.json();
    if (!eventId || focus === undefined) return NextResponse.json({ ok: false }, { status: 400 });
    const store = await getStore();
    await store.update("events", eventId, { headerFocus: Math.min(100, Math.max(0, Math.round(focus))) });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}