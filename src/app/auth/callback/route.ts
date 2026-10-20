import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { supabaseServer, sessionForUser } from "@/lib/auth";
import { claimInvitations } from "@/lib/members";
import { safeNext } from "@/lib/url";

// Back from an email link that Supabase sent itself. Trade the code for a session.
//
// A failure here used to be silent. The redirect went ahead with no session at all, the page it
// landed on bounced to /login, and someone who had never been here before went round and round. Now
// a dead or already-used link says so on the login page, which offers a fresh one.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const failure = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  const jar = await cookies();
  const remembered = jar.get("jollimo_next")?.value;
  // Where to land: the cookie the login page set when the address was typed.
  //
  // It used to be on the link as well, as ?next=..., so that opening the email in a different
  // browser still landed in the right place. That is why every live sign-in link was dead: Supabase
  // matches the redirect address exactly, and one extra character makes it send the email to its own
  // Site URL instead. The query is still read if it is there — an old link in somebody's inbox
  // should still work — but nothing new puts one there.
  //
  // Both halves go through safeNext(): a remembered cookie is still a value somebody could have set,
  // and "//evil.com" passes a startsWith("/") check.
  const asked = url.searchParams.get("next") ?? remembered ?? null;
  const next = safeNext(asked, url.origin);
  if (remembered) jar.delete("jollimo_next");

  const again = (why: string) =>
    NextResponse.redirect(new URL(`/login?err=${why}&next=${encodeURIComponent(next)}`, url.origin));

  if (failure) return again("expired");
  if (!code) return again("link");

  const sb = await supabaseServer();
  const { data, error } = await sb.auth.exchangeCodeForSession(code);
  const user = data.user;
  if (error || !user?.email) return again("expired");

  // The account row is created here, on the one path every verified login goes through.
  const session = await sessionForUser(user.id, user.email, (user.user_metadata?.name as string | undefined) ?? null);
  // AND ANY INVITATION WAITING FOR THAT ADDRESS IS CLAIMED HERE — the half that was missing. Only /join
  // claimed, and nothing produces a /join link: the letter sends people through this callback. Access
  // already worked by matching the address on the row, so an invited planner could get in; what did not
  // happen is the row remembering WHICH ACCOUNT accepted. Without that, somebody who later changes the
  // address on their account silently loses an event they were working on.
  await claimInvitations(session.account.id, user.email);
  return NextResponse.redirect(new URL(next, url.origin));
}
