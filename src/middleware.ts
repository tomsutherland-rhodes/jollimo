import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Keeps the Supabase session fresh on every request, and tells the app which page was asked for.
//
// The pathname header exists because a layout cannot see the url. Two things need it: the sign-in
// redirect, so somebody who asks for an event and signs in lands on that event rather than on the
// front page; and an event's tabs, so the page you are on is marked. Both are things a layout does
// once, rather than every page doing badly.
export async function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname);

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
