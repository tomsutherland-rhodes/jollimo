import { NextResponse, type NextRequest } from "next/server";
import { weeklyForAll } from "@/lib/weekly";

// Monday morning, from Vercel's cron (see vercel.json). Vercel sends the CRON_SECRET as a bearer token.
// Run it by hand with the same header, or with ?key= when testing locally.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  const key = new URL(req.url).searchParams.get("key") ?? "";
  if (secret && auth !== `Bearer ${secret}` && key !== secret) return NextResponse.json({ error: "No" }, { status: 401 });
  const sent = await weeklyForAll();
  return NextResponse.json({ sent: sent.length, results: sent });
}
