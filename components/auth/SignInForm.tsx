"use client";

import { useState } from "react";
import { Mail } from "lucide-react";
import { getSupabaseBrowser } from "@/lib/supabase/client";

// `withGoogle` comes from the server, which asked Supabase which providers this project has. A provider that
// is not enabled answers its own sign-in flow with a 400 and a wall of JSON, so the button is not drawn at all.
// Optional, defaulting to no: a caller that has not asked (the in-app gate) must not offer a door it cannot
// vouch for.
export function SignInForm({ next, withGoogle = false }: { next: string; withGoogle?: boolean }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  async function magicLink(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setError("Supabase is not configured.");
      return;
    }
    setState("sending");
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { error: signInError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: redirectTo },
    });
    if (signInError) {
      setError(signInError.message);
      setState("idle");
      return;
    }
    setState("sent");
  }

  async function google() {
    setError("");
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (oauthError) setError(oauthError.message);
  }

  if (state === "sent") {
    return (
      <div className="card" style={{ maxWidth: 580 }}>
        <p className="micro">Check your inbox</p>
        <h2 style={{ fontSize: 28, marginTop: 5 }}>A link is on its way.</h2>
        <p>We sent a magic link to <strong>{email}</strong>. Open it on this device to continue.</p>
      </div>
    );
  }

  return (
    <div className="card" style={{ maxWidth: 580 }}>
      <form className="form-stack" onSubmit={magicLink}>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        <label className="field">
          <span>Email</span>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            required
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={state === "sending"}>
          <Mail className="icon" /> {state === "sending" ? "Sending…" : "Send magic link"}
        </button>
      </form>
      {withGoogle ? (
        <>
          <div className="auth-divider"><span>or</span></div>
          <button type="button" className="btn btn-outline btn-block" onClick={google}>
            Continue with Google
          </button>
        </>
      ) : null}
    </div>
  );
}
