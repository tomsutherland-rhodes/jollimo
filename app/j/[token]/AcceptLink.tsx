"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { readableError, readableRpcError } from "@/lib/errors";

// JOINING, WHICH REQUIRES A PERSON.
//
// The link is public; becoming an organiser is not. If somebody is already signed in, one press adds them to the plan
// with the role the link carries. If they are not, they go to sign in with the link kept as the place to return to —
// so the invitation survives the round trip, which is the mistake this product kept making earlier.
export function AcceptLink({ token, slug }: { token: string; slug: string }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setSignedIn(false);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
  }, []);

  async function accept() {
    setError("");
    setBusy(true);
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setBusy(false);
      setError("This page could not reach Jollimo. Try again in a moment.");
      return;
    }
    const { data, error: rpcError } = await supabase.rpc("accept_invite_link", { p_token: token });
    setBusy(false);
    if (rpcError) {
      setError(readableRpcError(rpcError, "You could not be added to the plan."));
      return;
    }
    const payload = data as { ok?: boolean; error?: string } | null;
    if (!payload?.ok) {
      setError(readableError(payload?.error, "That did not work."));
      return;
    }
    setJoined(true);
    // A full navigation, so the workspace loads with the new membership rather than an old cache of it.
    window.location.assign(`/e/${slug}`);
  }

  if (signedIn === null) {
    return <section className="card"><p className="form-hint">Checking whether you are signed in…</p></section>;
  }

  if (!signedIn) {
    return (
      <section className="card">
        <p className="micro">One step</p>
        <h2>Sign in, and you are on the plan.</h2>
        <p>You do not need to remember this page — the invitation is kept for you and brought back after you sign in.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
          <Link className="btn btn-primary" href={`/signin?next=${encodeURIComponent(`/j/${token}`)}`}>
            Sign in or create an account <ArrowRight className="icon" />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="card">
      <p className="micro">One press</p>
      <h2>{joined ? "You are on the plan." : "Join this plan."}</h2>
      {error ? <div className="form-error" role="alert">{error}</div> : null}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
        <button type="button" className="btn btn-primary" onClick={() => void accept()} disabled={busy || joined}>
          <Check className="icon" /> {busy ? "Joining…" : joined ? "Joined" : "Join the plan"}
        </button>
        <Link className="btn btn-outline" href={`/p/${slug}`}>Look at the plan first</Link>
      </div>
    </section>
  );
}
