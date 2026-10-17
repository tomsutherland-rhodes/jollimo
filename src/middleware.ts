import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { safeNext } from "@/lib/url";

// Keeps the Supabase session fresh on every request, and tells the app which page was asked for.
//
// The pathname header exists because a layout cannot see the url, and the sign-in redirect needs it:
// somebody who asks for an event and signs in should land on that event rather than on the front
// page. It is set once here rather than every page working it out badly. (An event's tabs used to read
// it too; they take the current page as a prop now.)
export async function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname);

  // A failed sign-in link, or one that arrived at the project's Site URL instead of the callback.
  // Both used to be read by the front page, which could read a query string while it was a router.
  // The front page is the calendar now, and a calendar has no business being the thing that catches a
  // broken sign-in link — so the reading happens here, before any layout decides somebody is signed
  // out and sends them to the login page without the reason.
  const recovery = recoveryRedirect(req);
  if (recovery) return recovery;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return NextResponse.next({ request: { headers } });

  let res = NextResponse.next({ request: { headers } });
  const sb = createServerClient(url, anon, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) req.cookies.set(name, value);
        res = NextResponse.next({ request: { headers } });
        for (const { name, value, options } of list) res.cookies.set(name, value, options);
      },
    },
  });
  await sb.auth.getUser();
  return res;
}

/**
 * Where a broken or misplaced sign-in link belongs, or null when this is an ordinary request.
 *
 * Supabase does not send a broken link to /auth/callback: it sends it to the project's Site URL with
 * the reason in the query string. And it sends a REFUSED redirect to the Site URL too — it matches
 * the address it was given against its redirect allowlist exactly, and when that fails it falls back
 * to the Site URL — so when the Site URL is the app itself, both arrive at "/". Nothing used to read
 * either, so an expired link looked exactly like a working one: you arrived at the front page, were
 * sent onward, and were bounced to the login page with no explanation at all.
 *
 * The reason wins over the code when Supabase sent both: a link that expired cannot be exchanged.
 */
function recoveryRedirect(req: NextRequest): NextResponse | null {
  if (req.nextUrl.pathname !== "/") return null;
  const q = req.nextUrl.searchParams;

  const reason = q.get("error_code") ?? q.get("error");
  if (reason) {
    return NextResponse.redirect(new URL(`/login?err=${encodeURIComponent(reason)}`, req.url));
  }

  const code = q.get("code");
  if (!code) return null;

  // Our own path or nothing: "//evil.com" starts with a slash, so this is a same-origin check and not
  // a startsWith. See safeNext().
  const next = safeNext(q.get("next"), req.nextUrl.origin);
  const to = next === "/" ? "" : `&next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(new URL(`/auth/callback?code=${encodeURIComponent(code)}${to}`, req.url));
}

export const config = {
  // Everything that renders, and nothing that is a file.
  //
  // `auth/` and `join` are out, and that is not an optimisation. Both verify their own token and
  // write their own session cookies, and two Supabase clients writing cookies in one request is how
  // a fresh session gets clobbered by a stale refresh. The product this was ported from left both
  // out for exactly this reason, the comment explaining it went with the product, and the exclusion
  // went with it — which is a thing that was working before and stopped.
  matcher: [
    "/((?!_next/static|_next/image|auth/|join|.*\\.(?:ico|png|jpg|jpeg|svg|css|js|woff|woff2)$).*)",
  ],
};
