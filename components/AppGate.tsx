"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, CalendarDays, ListChecks, Users } from "lucide-react";
import { AppShell } from "./AppShell";
import { SignInForm } from "./auth/SignInForm";
import { startDemo, useApp } from "@/lib/store";
import { OfflineBanner } from "./OfflineBanner";

function Loading() {
  return (
    <div className="app-loading" role="status" aria-live="polite">
      <span className="app-loading-mark" />
      <p>Opening your workspace…</p>
    </div>
  );
}

// THE FRONT DOOR.
//
// Every stranger used to arrive at a login form: a slogan, an email field, and no statement of what the product
// is, who it is for, or what it costs. Ten out of ten people who tested it could not tell you what Jollimo was
// after a minute on the site.
//
// So the page now answers three questions before it asks for anything — what this is, who it is for, and what it
// costs — and puts the demo first, because the demo is the only thing that has ever convinced anybody.
function CloudLanding() {
  const pathname = usePathname();
  return (
    <main className="page page-wide">
      <div className="auth-topbar">
        <Link className="brand" href="/" aria-label="Jollimo home">
          <img src="/brand/jollimo-logo.png" alt="Jollimo" width={2040} height={800} />
        </Link>
        <nav className="topnav" aria-label="Account">
          <Link className="nav-link" href="/signin">Sign in</Link>
        </nav>
      </div>

      <section className="landing-hero">
        <div>
          <p className="eyebrow">One plan, everybody in it</p>
          <h1 className="display">
            Plan anything,<br /><em>together.</em>
          </h1>
          <p className="landing-lede">
            A birthday, a trip, a wedding, a works do, a coffee morning. Give everybody a clear role, agree who is
            doing what, and see the whole plan on one calm page — instead of one long group chat.
          </p>
          <div className="landing-actions">
            <button type="button" className="btn btn-primary" onClick={startDemo}>
              Look around the demo <ArrowRight className="icon" />
            </button>
            <Link className="btn btn-outline" href="/signin">Sign in</Link>
          </div>
          <p className="auth-note" style={{ marginTop: 10 }}>
            The demo is a real workspace with sample plans. It stays in this browser, sends nothing, and needs no
            account.
          </p>
        </div>

        {/* A drawn calendar rather than a screenshot: it stays sharp at any size, weighs nothing, and cannot go
            stale the way a screenshot of an old build does. */}
        <div className="landing-art" aria-hidden="true">
          <div className="landing-art-head">
            <span className="landing-art-title">November</span>
            <span className="tag">5 plans</span>
          </div>
          {[
            { day: "SAT 7", name: "Mum’s 70th", who: "Maya + 4", tone: "gold" },
            { day: "WED 11", name: "Studio move", who: "Jules + 2", tone: "olive" },
            { day: "SAT 14", name: "Lisbon long weekend", who: "Elle + 3", tone: "olive" },
            { day: "THU 26", name: "Friendsgiving", who: "Maya + 5", tone: "terra" },
          ].map((row) => (
            <div className="landing-art-row" key={row.name}>
              <span className="landing-art-day">{row.day}</span>
              <span className={`landing-art-pill is-${row.tone}`}>{row.name}</span>
              <span className="landing-art-who">{row.who}</span>
            </div>
          ))}
          <div className="landing-art-foot">
            <Users className="icon" /> 7 people · 19 open jobs · 2 done this week
          </div>
        </div>
      </section>

      <section className="landing-points">
        {[
          {
            icon: <Users className="icon" />,
            title: "Everyone has a role",
            body: "Owner, guest list, catering, transport — each with exactly the access it needs, so you can hand out work without handing over the keys.",
          },
          {
            icon: <ListChecks className="icon" />,
            title: "One owner per job",
            body: "Responsibilities, not a to-do soup. Every piece of work has somebody’s name on it and a date it is wanted by.",
          },
          {
            icon: <CalendarDays className="icon" />,
            title: "The day, hour by hour",
            body: "Zoom into the day itself and see what happens when — the running order, the overlaps, the thing nobody booked.",
          },
        ].map((point) => (
          <article className="landing-point" key={point.title}>
            <span className="landing-point-icon">{point.icon}</span>
            <h2>{point.title}</h2>
            <p>{point.body}</p>
          </article>
        ))}
      </section>

      <section className="landing-signin" id="signin">
        <div>
          <p className="eyebrow">Your account</p>
          <h2 className="display" style={{ fontSize: 40 }}>Come in.</h2>
          <p className="landing-lede" style={{ fontSize: 17 }}>
            Free while it is in beta. No card, no plan tiers to compare — make a plan, invite the people in it, and
            tell us what is missing.
          </p>
        </div>
        <div className="landing-signin-card">
          <SignInForm next={pathname} />
        </div>
      </section>

      <footer className="landing-foot">
        <span>Jollimo — plan anything, together.</span>
        <span>
          <Link href="/signin">Sign in</Link> · <Link href="/reset">Forgot password</Link>
        </span>
      </footer>
    </main>
  );
}

export function AppGate({ children }: { children: React.ReactNode }) {
  const { mode, authState, authError, offlineSince } = useApp();
  const pathname = usePathname();

  // PUBLIC PAGES DO NOT WAIT FOR A SESSION.
  //
  // Everything public used to sit behind the workspace's own loading state, so an invitation link showed "Preparing
  // your plans…" — a sentence about a workspace the visitor does not have — while a session was checked that the page
  // never needed. The public routes are decided first and rendered straight away.
  const isPublic =
    pathname === "/signin" ||
    pathname.startsWith("/reset") ||
    pathname.startsWith("/invite/") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/r/") ||
    pathname.startsWith("/j/");
  if (isPublic) return <>{children}</>;

  // ONLY KNOWN APP ROUTES ARE GATED.
  //
  // The gate used to catch everything, so a mistyped address answered 404 with "Preparing your plans…" — an empty
  // workspace loading screen in place of "this page isn't here", and, once signed out, the marketing landing on a URL
  // that does not exist. Unknown routes fall straight through to the not-found page, which is outside the workspace
  // and is what somebody who mistyped deserves to see.
  const isAppRoute =
    pathname === "/" ||
    pathname.startsWith("/plans") ||
    pathname.startsWith("/e/") ||
    pathname.startsWith("/billing");
  if (!isAppRoute) return <>{children}</>;

  if (mode === "cloud" && authState === "loading") return <Loading />;
  if (mode === "cloud" && authState === "error") {
    return (
      <main className="page page-narrow">
        <div className="not-found">
          <p className="eyebrow">Cloud workspace</p>
          <h1>We couldn’t open your plans.</h1>
          <p>{authError || "The workspace could not be loaded."}</p>
          <Link className="btn btn-primary btn-sm" href="/signin">Try signing in again</Link>
        </div>
      </main>
    );
  }
  if (mode === "cloud" && authState === "unauthenticated") {
    // Public routes. /reset belongs here for the obvious reason: password recovery is for people who cannot sign
    // in. Behind the landing it was unreachable, which is the one state the page exists for.
    if (isPublic) return <>{children}</>;
    return <CloudLanding />;
  }
  return (
    <AppShell>
      <OfflineBanner savedAt={offlineSince} />
      {children}
    </AppShell>
  );
}
