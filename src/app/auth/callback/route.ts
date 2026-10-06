import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { supabaseServer, sessionForUser } from "@/lib/auth";

// Back from an email link that Supabase sent itself. Trade the code for a session, then attach
// this login to any seat it was invited to.
//
// Committee invitations no longer come through here: they carry a token hash and land on /join,
// which needs no PKCE verifier cookie and therefore works in whichever browser opened the
// email. This path is still used by /welcome and /login, where the person typed the address
// themselves in this browser.
//
// A failure here used to be silent. The redirect went ahead with no session at all, the event
// page bounced to /login, and someone who had never been here before went round and round.
// Now a dead or already-used link says so, and the welcome page offers a fresh one.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const failure = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  const jar = await cookies();
  const remembered = jar.get("jollimo_next")?.value;
  // `next` now rides on the link itself as well as in the cookie: the cookie only exists in the
  // browser that asked, and email is read somewhere else.
  const asked = url.searchParams.get("next") ?? (remembered && remembered.startsWith("/") ? remembered : "/");
  const next = asked.startsWith("/") ? asked : "/";
  if (remembered) jar.delete("jollimo_next");

  const again = (why: string) =>
    NextResponse.redirect(new URL(`/welcome?err=${why}&next=${encodeURIComponent(next)}`, url.origin));

  if (failure) return again("expired");
  if (!code) return again("link");

  const sb = await supabaseServer();
  const { data, error } = await sb.auth.exchangeCodeForSession(code);
  const user = data.user;
  if (error || !user?.email) return again("expired");

  // Attach the account id, not the auth uid: people.user_id lives in the accounts id space.
  // This is the moment a login is created, so it is the right place to claim every seat that
  // was already waiting for this email address.
  await sessionForUser(user.id, user.email, (user.user_metadata?.name as string | undefined) ?? null);
  return NextResponse.redirect(new URL(next, url.origin));
}
