import { NextResponse, type NextRequest } from "next/server";
import { weeklyForAll } from "@/lib/weekly";

// Monday morning, from Vercel's cron (see vercel.json). Vercel sends the CRON_SECRET as a bearer
// token, and that is now the only way in. The old ?key= version put the secret in a url, where it
// lands in access logs and browser history, which is a silly way to lose one.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  // A missing secret on a real deployment is a misconfiguration, and the safe reading of a
  // misconfiguration is no: this route emails every seat holder of every live event. On a laptop
  // there is no secret and nothing worth protecting.
  if (!secret) {
    if (process.env.VERCEL) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  } else if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No" }, { status: 401 });
  }
  const sent = await weeklyForAll();
  return NextResponse.json({ sent: sent.length, results: sent });
}
