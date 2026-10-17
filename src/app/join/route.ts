import { NextResponse, type NextRequest } from "next/server";
import { sessionForUser, supabaseServer } from "@/lib/auth";
import { claimInvitations } from "@/lib/members";
import { safeNext } from "@/lib/url";

// Pressing an invitation.
//
// A token hash rather than a code. A code needs the verifier cookie that only the browser which
// asked for it holds, and the point of an invitation is that the person pressing it is somewhere
// else — a different browser, a phone, or a link pasted into WeChat. So this verifies the token
// itself, makes the session here, and claims every invitation waiting for that address.
//
// A failure says so on the login page rather than going round in circles.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") ?? "magiclink";

  const asked = url.searchParams.get("next") ?? "/events";
  // A same-origin check rather than a startsWith: "//evil.com" starts with a slash. See safeNext().
  const next = safeNext(asked, url.origin);

  if (!token) return NextResponse.redirect(new URL("/login?err=link", url.origin));

  const sb = await supabaseServer();
  const { data, error } = await sb.auth.verifyOtp({ type: type as "magiclink", token_hash: token });
  const user = data.user;
  if (error || !user?.email) return NextResponse.redirect(new URL("/login?err=expired", url.origin));

  const session = await sessionForUser(user.id, user.email, (user.user_metadata?.name as string | undefined) ?? null);
  // A write, so it happens here rather than in a page render. This is the moment an invitation stops
  // being an address and becomes a person.
  await claimInvitations(session.account.id, session.email);

  return NextResponse.redirect(new URL(next, url.origin));
}
