"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppShell } from "./AppShell";
import { SignInForm } from "./auth/SignInForm";
import { startDemo, useApp } from "@/lib/store";

function Loading() {
  return (
    <div className="app-loading" role="status" aria-live="polite">
      <span className="app-loading-mark" />
      <p>Opening your workspace…</p>
    </div>
  );
}

function CloudLanding() {
  const pathname = usePathname();
  return (
    <main className="page page-narrow">
      <div className="auth-topbar">
        <Link className="brand" href="/" aria-label="Jollimo home">
          <img src="/brand/jollimo-logo.png" alt="Jollimo" width={2040} height={800} />
        </Link>
        <span className="tag tag-gold">Cloud account</span>
      </div>
      <div className="auth-shell" style={{ marginTop: 30 }}>
        <p className="eyebrow">Jollimo account</p>
        <h1 className="display">Your plans, <em>with you.</em></h1>
        <p className="page-lede" style={{ marginBottom: 24 }}>
          Sign in to open the shared workspace. Every event, role and responsibility follows your account.
        </p>
        <SignInForm next={pathname} />
        <div className="auth-divider"><span>or</span></div>
        <button type="button" className="btn btn-outline btn-block" onClick={startDemo}>
          Look around first — no account
        </button>
        <p className="auth-note" style={{ marginTop: 12 }}>
          The demo is a real workspace with sample plans. It keeps everything in this browser and touches no
          account. Sign in whenever you want your own plans saved.
        </p>
      </div>
    </main>
  );
}

export function AppGate({ children }: { children: React.ReactNode }) {
  const { mode, authState, authError } = useApp();
  const pathname = usePathname();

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
    if (pathname === "/signin" || pathname.startsWith("/reset") || pathname.startsWith("/invite/")) {
      return <>{children}</>;
    }
    return <CloudLanding />;
  }
  return <AppShell>{children}</AppShell>;
}
