import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { signOut } from "@/app/actions";
import { Logo } from "@/components/Logo";
import { getSession } from "@/lib/auth";

// Everything you can only see signed in.
//
// The session is checked here, once, so no page below has to: a page under (app) either has somebody
// signed in or it never renders. The `next` it remembers is where they were going, so the emailed
// link brings them back to it rather than to the front page.

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login?next=/events");

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-rule">
        <div className="px-6 md:px-12 py-4 flex items-center gap-6 max-w-5xl mx-auto w-full">
          <Logo href="/events" />
          <nav className="ml-auto flex items-center gap-5 text-sm">
            <Link className="btn btn-accent btn-sm" href="/start">
              Start an event
            </Link>
            <form action={signOut}>
              <button className="text-muted hover:text-ink cursor-pointer" type="submit">
                Sign out
              </button>
            </form>
          </nav>
        </div>
      </header>

      <main className="flex-1 px-6 md:px-12 py-10 w-full max-w-5xl mx-auto">{children}</main>

      <footer className="border-t border-rule mt-10">
        <div className="px-6 md:px-12 py-6 flex flex-wrap gap-2 justify-between text-sm text-muted max-w-5xl mx-auto w-full">
          <span>{session.email}</span>
          <span>Stuck? Reply to any email from us and a person answers.</span>
        </div>
      </footer>
    </div>
  );
}
