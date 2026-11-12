"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, List, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "@/lib/store";
import { ProfileMenu } from "./ProfileMenu";
import { CommandPalette } from "./CommandPalette";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { mode } = useApp();

  function openNewEvent() {
    if (pathname === "/") window.dispatchEvent(new Event("jollimo:new-event"));
    else router.push("/?new=1");
  }
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" href="/" aria-label="Jollimo home">
            <img src="/brand/jollimo-logo.png" alt="Jollimo" width={2040} height={800} />
          </Link>
          <nav className="topnav" aria-label="Primary">
            <Link className={`nav-link${pathname === "/" ? " is-active" : ""}`} href="/">
              <CalendarDays className="icon" /> Plans
            </Link>
            {/* The calendar answers "how does this month look". This answers "what have I got on" — a different
                question, and one that deserves a click of its own rather than a toggle inside a card header. */}
            <Link className={`nav-link${pathname === "/plans" ? " is-active" : ""}`} href="/plans">
              <List className="icon" /> List
            </Link>
          </nav>
          <div className="top-actions">
            {/* A signed-in person does not need to be told they are in "Cloud" — that is a fact about the
                infrastructure, not about their plans. The demo keeps its label, because there the word is doing
                real work: it warns that nothing here is saved to an account. */}
            {mode === "local" ? (
              <span className="demo-pill"><span className="demo-dot" /> Demo</span>
            ) : null}
            <button type="button" className="btn btn-outline btn-sm" onClick={openNewEvent}><Plus className="icon" /> New plan</button>
            <ProfileMenu />
          </div>
        </div>
      </header>
      <div id="main" tabIndex={-1} className="main-region">{children}</div>
      <CommandPalette />
    </div>
  );
}
