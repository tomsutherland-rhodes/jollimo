"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CreditCard, LockKeyhole } from "lucide-react";
import { useApp } from "@/lib/store";
import { useToast } from "./ToastProvider";

export function BillingPanel({ stripeReady }: { stripeReady: boolean }) {
  const { currentProfile, mode } = useApp();
  const { notify } = useToast();
  const [busy, setBusy] = useState<"checkout" | "portal" | null>(null);
  const [account, setAccount] = useState<{ plan: string; status: string; currentPeriodEnd: string | null; hasCustomer: boolean } | null>(null);

  useEffect(() => {
    if (mode !== "cloud") return;
    let active = true;
    fetch("/api/billing/status")
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => { if (active && payload) setAccount(payload); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [mode]);

  const isPlus = account?.plan === "plus" && ["active", "trialing"].includes(account.status);

  async function go(kind: "checkout" | "portal") {
    setBusy(kind);
    try {
      const response = await fetch(`/api/stripe/${kind}`, { method: "POST" });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401 && payload.signIn) {
        window.location.href = payload.signIn;
        return;
      }
      if (!response.ok || !payload.url) {
        notify(payload.error || "Billing is not available yet.", "error");
        return;
      }
      window.location.href = payload.url;
    } catch {
      notify("Billing is not reachable right now.", "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="page page-narrow">
      <p className="eyebrow">Plan &amp; billing</p>
      <h1 className="display" style={{ marginBottom: 10 }}>Free beta. <em>No surprises.</em></h1>
      <p className="page-lede" style={{ marginBottom: 28 }}>
        Jollimo is free while the beta is being tested. Stripe is the settlement provider; paid plans can be switched on later without changing the working plan.
      </p>

      <div className="billing-grid">
        <section className="card billing-plan">
          <div className="card-head">
            <div><p className="micro">Current plan</p><h2>{isPlus ? "Jollimo Plus" : "Free beta"}</h2></div>
            <span className="tag tag-gold">{isPlus ? (account?.status === "trialing" ? "Trial" : "Active") : "Active"}</span>
          </div>
          <p>{isPlus ? "Your paid plan is active. Manage it through the Stripe Billing Portal." : "Every plan, every organiser, every role. No card required."}</p>
          <ul className="check-list" style={{ marginTop: 15 }}>
            <li>Unlimited plans during the beta</li>
            <li>Up to 10 organisers per event</li>
            <li>Custom roles and responsibilities</li>
            <li>Calendar and list surfaces</li>
          </ul>
        </section>

        <section className="card billing-panel">
          <div className="card-head">
            <div><p className="micro">Payment settlement</p><h2>Stripe</h2></div>
            <span className={`tag ${stripeReady ? "" : "tag-muted"}`}>{stripeReady ? "Ready" : "Not connected"}</span>
          </div>
          {stripeReady ? (
            <>
              <p>When a paid plan is enabled, checkout and invoices run through Stripe. No card data is stored by Jollimo.</p>
              {!isPlus ? (
                <button type="button" className="btn btn-primary" onClick={() => go("checkout")} disabled={busy !== null}>
                  <CreditCard className="icon" /> {busy === "checkout" ? "Opening…" : "Upgrade to Plus"}
                </button>
              ) : null}
              {account?.hasCustomer ? (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => go("portal")} disabled={busy !== null}>
                  {busy === "portal" ? "Opening…" : "Manage billing & invoices"} <ArrowUpRight className="icon" />
                </button>
              ) : null}
              <p className="form-hint">Signed in as {currentProfile.email}. The local demo workspace is separate from a production billing account.</p>
            </>
          ) : (
            <>
              <div className="billing-lock"><LockKeyhole className="icon" /><p className="micro">{mode === "cloud" ? "Cloud workspace" : "Local demo"}</p></div>
              <p>Stripe is not connected to this local build. Add the production keys to enable checkout, invoices and the Billing Portal.</p>
              <p className="form-hint">This page never asks for card details. Payment fields are hosted by Stripe.</p>
            </>
          )}
        </section>
      </div>

      <div style={{ marginTop: 20 }}>
        <Link className="btn btn-ghost btn-sm" href="/">Back to your plans</Link>
      </div>
    </div>
  );
}
