import Link from "next/link";
import { SignInForm } from "@/components/auth/SignInForm";
import { supabaseConfigured } from "@/lib/env";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next = "/", error } = await searchParams;
  return (
    <main className="page page-narrow">
      <div className="auth-shell">
        <p className="eyebrow">Jollimo account</p>
        <h1 className="display">Your plans, <em>with you.</em></h1>
        <p className="page-lede" style={{ marginBottom: 26 }}>
          Sign in with a magic link or Google. In this build, accounts are only enabled when the Supabase project is connected.
        </p>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        {supabaseConfigured ? (
          <SignInForm next={next} />
        ) : (
          <div className="card" style={{ maxWidth: 580 }}>
            <h2 style={{ fontSize: 26 }}>Cloud sign-in is not configured.</h2>
            <p>The app is running in local demo mode. Add the Supabase URL and anon key to enable accounts, then restart.</p>
            <Link className="btn btn-primary btn-sm" href="/">Back to the demo</Link>
          </div>
        )}
        <p className="auth-note">The local demo does not require an account and keeps its workspace in this browser.</p>
      </div>
    </main>
  );
}
