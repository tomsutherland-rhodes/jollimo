import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Keeps the Supabase session fresh on every request. Does nothing when running on your own machine.
export async function middleware(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return NextResponse.next();

  let res = NextResponse.next({ request: req });
  const sb = createServerClient(url, anon, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) req.cookies.set(name, value);
        res = NextResponse.next({ request: req });
        for (const { name, value, options } of list) res.cookies.set(name, value, options);
      },
    },
  });
  await sb.auth.getUser();
  return res;
}

export const config = {
  // Only the pages that need a session. The public ones — a guest's event page, a supplier's reply
  // link, a ticket, an uploaded file, and an event's calendar feed — and the Monday cron were each
  // paying for a network round trip to Supabase on every request, for a session none of them uses.
  //
  // /join and the email-link callback are left out for a second reason: they verify their own
  // tokens and write their own cookies, and two clients writing cookies in one request is how a
  // fresh session gets clobbered by a stale refresh.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|fonts|join|auth/|p/|r/|ticket/|u/|calendar/|api/weekly).*)"],
};
