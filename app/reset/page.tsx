"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mail, KeyRound } from "lucide-react";
import { getSupabaseBrowser } from "@/lib/supabase/client";

// PASSWORD RECOVERY, WHICH DID NOT EXIST.
//
// Every sign-in screen on the internet has "Forgot password?" next to the password field. This one did not: a
// wrong password answered "that email and password do not match an account" and left the person with nothing to
// do. The recovery handler was in the client bundle; there was simply no way to reach it.
//
// Two states, because a reset link arrives as a session:
//   * nobody signed in  → ask for the address, send the link
//   * a recovery session → the link has been opened; ask for the new password
export default function ResetPage() {
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setReady(true);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      setHasSession(Boolean(data.session));
      setEmail(data.session?.user.email ?? "");
      setReady(true);
    });
  }, []);

  async function sendLink(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setDone("");
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setError("Accounts are not configured on this deployment.");
      return;
    }
    if (!email.trim()) {
      setError("Add the email address you signed up with.");
      return;
    }
    setBusy(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=/reset`;
    const { error: sendError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    setBusy(false);
    if (sendError) {
      setError(sendError.message);
      return;
    }
    // Say the same thing whether or not the address exists: an answer that differs would let anybody test which
    // addresses have accounts.
    setDone("If that address has an account, a reset link is on its way. It opens this page.");
  }

  async function setNewPassword(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setDone("");
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    if (password.length < 6) {
      setError("Passwords need at least six characters.");
      return;
    }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setDone("Password changed. You can carry on.");
  }

  if (!ready) {
    return (
      <main className="page page-narrow">
        <div className="app-loading" role="status" aria-live="polite">
          <span className="app-loading-mark" />
          <p>Opening…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="page page-narrow">
      <div className="auth-shell">
        <p className="eyebrow">Jollimo account</p>
        <h1 className="display">{hasSession ? <>Choose a new <em>password.</em></> : <>Forgot your <em>password?</em></>}</h1>
        <p className="page-lede" style={{ marginBottom: 24 }}>
          {hasSession
            ? "You are here from a reset link. Pick something new and carry on."
            : "Tell us the address you signed up with and we will send a link to set a new one."}
        </p>

        <div className="card" style={{ maxWidth: 580 }}>
          {error ? <div className="form-error" role="alert">{error}</div> : null}
          {done ? <p className="auth-note">{done}</p> : null}

          {hasSession ? (
            <form className="form-stack" onSubmit={setNewPassword}>
              <label className="field">
                <span>New password</span>
                <input
                  className="input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  placeholder="At least six characters"
                  required
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <KeyRound className="icon" /> {busy ? "Saving…" : "Set the new password"}
              </button>
            </form>
          ) : (
            <form className="form-stack" onSubmit={sendLink}>
              <label className="field">
                <span>Email</span>
                <input
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Mail className="icon" /> {busy ? "Sending…" : "Send the reset link"}
              </button>
            </form>
          )}

          <p className="auth-note" style={{ marginTop: 14 }}>
            <Link href="/signin">Back to sign in</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
