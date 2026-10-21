import { NextResponse } from "next/server";

// WHICH BUILD IS LIVE.
//
// Twice in one afternoon a deploy was reported "live" by a probe that could not actually see it: the first
// time the old deployment answered a 200, the second time a CSS chunk hash turned out to be a content hash
// that three deploys had not changed. Both times the honest answer was "I cannot tell from here", and both
// times it cost a round trip with the person who could.
//
// So the deployment says which commit it is. Vercel sets these on every build; locally they are absent and
// this answers with nulls, which is the truth rather than a failure.
//
// Nothing secret: a commit sha, a branch and a hostname. A visitor can already see the hostname and the
// branch is public in the repository.
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    {
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      message: process.env.VERCEL_GIT_COMMIT_MESSAGE?.split("\n")[0] ?? null,
      branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
      environment: process.env.VERCEL_ENV ?? null,
      deployment: process.env.VERCEL_URL ?? null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
