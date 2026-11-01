import { NextResponse } from "next/server";

// WHICH BUILD IS LIVE.
//
// There is no other way to answer that from outside. A deployment that quietly failed leaves the previous one
// serving, and the previous one looks exactly like a working site — so "did my push land?" becomes a guess
// about CSS hashes. It cost an hour today: four pushes, two of them rejected, and no signal beyond a page that
// kept rendering.
//
// Vercel sets these on every build. Nothing here is secret: a commit hash is public the moment it is pushed,
// and the deployment hostname is not a credential.

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      message: process.env.VERCEL_GIT_COMMIT_MESSAGE ?? null,
      branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
      environment: process.env.VERCEL_ENV ?? null,
      deployment: process.env.VERCEL_URL ?? null,
    },
    // Never cached: the whole point is that it changes when a deployment lands.
    { headers: { "Cache-Control": "no-store" } },
  );
}
