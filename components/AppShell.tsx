"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "@/lib/store";
import { ProfileMenu } from "./ProfileMenu";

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
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" href="/" aria-label="Jollimo home">
            <img src="/brand/jollimo-logo.png" alt="Jollimo" width={2040} height={800} />
          </Link>
          <nav className="topnav" aria-label="Primary">
            <Link className={`nav-link${pathname === "/" ? " is-active" : ""}`} href="/">
              <CalendarDays className="icon" /> Plans
            </Link>
          </nav>
          <div className="top-actions">
            <span className="demo-pill"><span className="demo-dot" /> {mode === "cloud" ? "Cloud" : "Demo"}</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={openNewEvent}><Plus className="icon" /> New event</button>
            <ProfileMenu />
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
