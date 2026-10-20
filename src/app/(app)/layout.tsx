import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { signOut } from "@/app/actions";
import { Logo } from "@/components/Logo";
import { getSession } from "@/lib/auth";
// The planner's own stylesheet, at the level of the whole signed-in app rather than of one event's
// pages. It was imported by e/[id]/layout.tsx, which meant every `pl-` class used anywhere else —
// the event list, the way in, the first question's cards — silently had no rules behind it.
import "@/components/planner/planner.css";

// Everything you can only see signed in.
//
// The session is checked here, once, so no page below has to: a page under (app) either has somebody
// signed in or it never renders. The `next` it remembers is the page they actually asked for, read
// off the header the middleware sets — a layout cannot see the url, and sending everybody to
// /events after signing in is the one papercut a new user meets first.

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) {
    const asked = (await headers()).get("x-pathname") ?? "/";
    // Only ever our own paths, never a whole url: an open redirect is a gift to a phishing email.
    const next = asked.startsWith("/") ? asked : "/";
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-rule">
        <div className="px-6 md:px-12 py-4 flex items-center gap-6 max-w-[var(--page-max)] mx-auto w-full">
          {/* The logo is home, and home is the calendar — the page that shows everything at once.
              The list of events is one press away in the nav rather than behind the logo. */}
          <Logo href="/" />
          <nav className="ml-auto flex items-center gap-3 md:gap-5 text-sm">
            {/* Hidden on a phone, where three nav items wrap onto two lines each and the header
                becomes a grey knot. The list is still reachable — the calendar links to it at the
                bottom of the page, which is where a phone ends up anyway. */}
            <Link className="hidden md:inline text-muted hover:text-ink no-underline" href="/events">
              Your events
            </Link>
            <Link className="btn btn-accent btn-sm whitespace-nowrap" href="/start">
              Start an event
            </Link>
            <form action={signOut}>
              <button className="text-muted hover:text-ink cursor-pointer whitespace-nowrap" type="submit">
                Sign out
              </button>
            </form>
          </nav>
        </div>
      </header>

      {/* No width or padding here on purpose. A module's pages are full-bleed — a travel page has its
          own hero and its own 1120px wrap — while Your events and the create form read better narrow.
          Each page decides, rather than every page inheriting one answer. */}
      <main className="flex-1">{children}</main>

      <footer className="border-t border-rule mt-10">
        <div className="px-6 md:px-12 py-6 flex flex-wrap gap-2 justify-between text-sm text-muted max-w-[var(--page-max)] mx-auto w-full">
          <span>{session.email}</span>
          <span>Stuck? Reply to any email from us and a person answers.</span>
        </div>
      </footer>
    </div>
  );
}
