import Link from "next/link";
import { SignInForm } from "@/components/auth/SignInForm";
import { supabaseConfigured } from "@/lib/env";

// WHICH PROVIDERS THIS PROJECT ACTUALLY HAS.
//
// The form offered "Continue with Google" to everybody, and a project with only the email provider answers
// that press with `{"code":400,"error_code":"validation_failed","msg":"Unsupported provider: provider is not
// enabled"}` — in the address bar, as raw JSON, because the OAuth flow navigates. Offering a door that opens
// onto an error is worse than not offering the door: it reads as a broken product rather than an unconfigured
// one.
//
// Supabase publishes the enabled providers to anybody holding the publishable key, so ask it rather than
// keeping a second list to drift. A failure to ask means "not enabled": a sign-in page that quietly offers one
// working method is better than one that guesses.
async function googleEnabled(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  try {
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      // Five minutes: long enough that the page is not calling Supabase on every view, short enough that
      // enabling the provider in the dashboard shows up without a redeploy.
      next: { revalidate: 300 },
    });
    if (!response.ok) return false;
    const settings = (await response.json()) as { external?: Record<string, boolean> };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next = "/", error } = await searchParams;
  const withGoogle = supabaseConfigured ? await googleEnabled() : false;

  return (
    <main className="page page-narrow">
      <div className="auth-shell">
        <p className="eyebrow">Jollimo account</p>
        <h1 className="display">Your plans, <em>with you.</em></h1>
        <p className="page-lede" style={{ marginBottom: 26 }}>
          {withGoogle ? "Sign in with your email and password, a magic link, or Google." : "Sign in with your email and password, or a magic link."} In this build,
          accounts are only enabled when the Supabase project is connected.
        </p>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        {supabaseConfigured ? (
          <SignInForm next={next} withGoogle={withGoogle} />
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
