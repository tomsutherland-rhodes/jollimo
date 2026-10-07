import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { supabaseServer, sessionForUser } from "@/lib/auth";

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
  // `next` now rides on the link itself as well as in the cookie: the cookie only exists in the
  // browser that asked, and email is read somewhere else.
  const asked = url.searchParams.get("next") ?? (remembered && remembered.startsWith("/") ? remembered : "/");
  const next = asked.startsWith("/") ? asked : "/";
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
  await sessionForUser(user.id, user.email, (user.user_metadata?.name as string | undefined) ?? null);
  return NextResponse.redirect(new URL(next, url.origin));
}
