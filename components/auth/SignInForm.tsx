"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail } from "lucide-react";
import { getSupabaseBrowser } from "@/lib/supabase/client";

// THREE WAYS IN, AND THE FIRST ONE DOES NOT NEED THE POSTMAN.
//
// Email and password is the front door: it works on a project whose mail provider is unconfigured, rate
// limited or slow, which is every project on its first afternoon. A magic link is offered beside it for people
// who would rather not keep a password, and Google appears only when the project actually has it enabled.
//
// `withGoogle` is decided on the server (the sign-in page asked Supabase which providers exist). A provider
// that is not enabled answers its own flow with a 400 and a wall of JSON, so the button is not drawn at all.
// Optional, defaulting to no: the in-app gate has not asked and must not offer a door it cannot vouch for.
export function SignInForm({ next, withGoogle = false }: { next: string; withGoogle?: boolean }) {
  const router = useRouter();
  const [intent, setIntent] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState<null | "password" | "link" | "resend">(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [awaitingConfirm, setAwaitingConfirm] = useState("");
  const [linkSent, setLinkSent] = useState(false);

  /** Supabase's messages are for developers; these say what the person can do about it. */
  function readable(message: string): string {
    const text = message.toLowerCase();
    if (text.includes("invalid login credentials")) return "That email and password do not match an account.";
    if (text.includes("email not confirmed")) return "That account still needs confirming. Use the link in its email, or sign in with a link instead.";
    if (text.includes("password should be at least")) return "Passwords need at least six characters.";
    if (text.includes("already registered") || text.includes("already been registered")) return "There is already an account with that email. Sign in instead.";
    if (text.includes("rate limit") || text.includes("too many")) return "Too many attempts just now. Wait a minute and try again.";
    if (text.includes("unable to validate email")) return "That email address does not look right.";
    return message;
  }

  async function withPassword(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setError("Accounts are not configured on this deployment.");
      return;
    }
    if (password.length < 6) {
      setError("Passwords need at least six characters.");
      return;
    }

    setBusy("password");
    if (intent === "signup") {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
          data: fullName.trim() ? { full_name: fullName.trim() } : undefined,
        },
      });
      setBusy(null);
      if (signUpError) {
        setError(readable(signUpError.message));
        return;
      }
      // With email confirmation on, Supabase returns a user and no session: say what to do rather than
      // pretending it worked.
      if (!data.session) {
        setAwaitingConfirm(email.trim());
        setNotice("Account created. Open the confirmation email, then sign in here.");
        return;
      }
    } else {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      setBusy(null);
      if (signInError) {
        setError(readable(signInError.message));
        return;
      }
    }
    router.replace(next);
    router.refresh();
  }

// The confirmation email is the only way in, so it has to be requestable again. An account whose email never
  // arrived was previously unrecoverable: no resend, no reset, no route at all.
  async function resendConfirmation() {
    setError("");
    setNotice("");
    const supabase = getSupabaseBrowser();
    if (!supabase || !awaitingConfirm) return;
    setBusy("resend");
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: awaitingConfirm,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setBusy(null);
    setNotice(resendError ? `Could not send it again: ${resendError.message}` : `Sent again to ${awaitingConfirm}. It can take a minute to arrive.`);
  }

  async function magicLink() {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("Add your email first, then ask for a link.");
      return;
    }
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setError("Accounts are not configured on this deployment.");
      return;
    }
    setBusy("link");
    const { error: linkError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    setBusy(null);
    if (linkError) {
      setError(readable(linkError.message));
      return;
    }
    setLinkSent(true);
  }

  async function google() {
    setError("");
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { error: oauthError } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (oauthError) setError(oauthError.message);
  }

  if (linkSent) {
    return (
      <div className="card" style={{ maxWidth: 580 }}>
        <p className="micro">Check your inbox</p>
        <h2 style={{ fontSize: 28, marginTop: 5 }}>A link is on its way.</h2>
        <p>
          We sent a sign-in link to <strong>{email}</strong>. Open it on this device to continue.
        </p>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          style={{ marginTop: 14 }}
          onClick={() => setLinkSent(false)}
        >
          Use a password instead
        </button>
      </div>
    );
  }

  const linkish = {
    background: "none",
    border: 0,
    padding: 0,
    font: "inherit",
    color: "inherit",
    textDecoration: "underline",
    cursor: "pointer",
  } as const;

  return (
    <div className="card" style={{ maxWidth: 580 }}>
      <form className="form-stack" onSubmit={withPassword}>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        {notice ? <p className="auth-note">{notice}</p> : null}
        {/* A name, because a name is what every other person in the plan will see — and because without it the
            account is named after its email address: "tom.sutherland.rhodes" in the organiser stack. */}
        {intent === "signup" ? (
          <label className="field">
            <span>Your name</span>
            <input
              className="input"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              autoComplete="name"
              placeholder="How your name should appear to the others"
            />
          </label>
        ) : null}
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
        <label className="field">
          <span>Password</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={intent === "signup" ? "At least six characters" : "Your password"}
            autoComplete={intent === "signup" ? "new-password" : "current-password"}
            minLength={6}
            required
          />
        </label>
        {intent === "signin" ? (
          <p className="auth-note" style={{ marginTop: -4 }}>
            <Link href="/reset">Forgot your password?</Link>
          </p>
        ) : null}
        <button type="submit" className="btn btn-primary" disabled={busy !== null}>
          {busy === "password" ? "One moment…" : intent === "signup" ? "Create account" : "Sign in"}
        </button>
        {awaitingConfirm ? (
          <button type="button" className="btn btn-outline btn-sm" onClick={resendConfirmation} disabled={busy !== null}>
            <Mail className="icon" /> {busy === "resend" ? "Sending…" : "Send the confirmation email again"}
          </button>
        ) : null}
      </form>

      <p className="auth-note" style={{ marginTop: 12 }}>
        {intent === "signup" ? (
          <>
            Already have an account?{" "}
            <button type="button" style={linkish} onClick={() => { setIntent("signin"); setError(""); setNotice(""); }}>
              Sign in
            </button>
          </>
        ) : (
          <>
            No account yet?{" "}
            <button type="button" style={linkish} onClick={() => { setIntent("signup"); setError(""); setNotice(""); }}>
              Create one
            </button>
          </>
        )}
      </p>

      <div className="auth-divider"><span>or</span></div>
      <button type="button" className="btn btn-outline btn-block" onClick={magicLink} disabled={busy !== null}>
        <Mail className="icon" /> {busy === "link" ? "Sending…" : "Email me a sign-in link"}
      </button>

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
