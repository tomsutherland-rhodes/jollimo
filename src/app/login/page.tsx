import Link from "next/link";
import { Logo } from "@/components/Logo";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getSession, supabaseServer } from "@/lib/auth";
import { emailRedirectUrl, safeNext } from "@/lib/url";
import { Why } from "@/components/ui";

export const dynamic = "force-dynamic";

// A link that did not work lands back here carrying a code rather than a sentence.
//
// Three of these are the app's own: what the callback sends, and what this page sends. The last two
// are Supabase's, and they arrive on the front page rather than on the callback — a link that was
// already opened, or opened too late, is sent to the project's Site URL with its reason attached.
const MESSAGES: Record<string, string> = {
  email: "Type your email first.",
  expired: "That link has expired, or it has already been used once. Send yourself another one.",
  link: "That link was not complete. Send yourself another one.",
  otp_expired: "That link has expired, or it has already been used once. A link works once, and they do not last for ever.",
  access_denied: "That link was refused. Send yourself a new one.",
};

async function sendLink(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  // Where to land after the link is pressed. Kept in a cookie because the link itself must match the
  // allowed address exactly. Sanitised on the way IN rather than on the way out: a cookie is still a
  // value somebody could have set, and "//evil.com" passes a startsWith("/") check.
  const next = safeNext(String(formData.get("next") ?? "/"));
  if (!email) redirect(`/login?err=email&next=${encodeURIComponent(next)}`);
  if (next !== "/") {
    const jar = await cookies();
    jar.set("jollimo_next", next, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
  }
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithOtp({
    email,
    // The address, exactly — see emailRedirectUrl(). Nothing may be appended to it, and the journey
    // to finding that out is recorded there.
    options: { emailRedirectTo: emailRedirectUrl() },
  });
  if (error) redirect(`/login?err=${encodeURIComponent(error.message)}&next=${encodeURIComponent(next)}`);
  redirect(`/login?sent=${encodeURIComponent(email)}`);
}

export default async function Login({ searchParams }: { searchParams: Promise<{ sent?: string; err?: string; next?: string }> }) {
  const { sent, err, next } = await searchParams;
  const safe = safeNext(next);
  const session = await getSession();
  if (session) redirect(safe);
  return (
    <main className="min-h-screen px-6 md:px-20 py-16 max-w-6xl mx-auto w-full"><div className="max-w-xl">
      <Logo />
      <h1 className="display text-5xl md:text-6xl mt-16 mb-6">Sign in</h1>
      {sent ? (
        <div className="flex flex-col gap-3">
          <p className="text-2xl leading-relaxed">Now open your email. Press the link in the one from Jollimo.</p>
          <p className="text-lg text-ink-soft">Sent to {sent}. <Link href={`/login?next=${encodeURIComponent(safe)}`}>Wrong address?</Link></p>
          <Why label="Nothing arrived?">Wait two minutes. Look in junk or spam. Still nothing? Go back and type the address again, slowly.</Why>
        </div>
      ) : (
        <form action={sendLink} className="flex flex-col gap-3">
          <input type="hidden" name="next" value={safe} />
          <label className="label text-base" htmlFor="email">Type your email address</label>
          <input id="email" name="email" type="email" required className="field text-xl py-4" autoComplete="email" placeholder="you@example.com" autoFocus />
          {err ? (
            <p className="text-late">
              {MESSAGES[err] ?? "That link did not work. Send yourself another one."}
              {/* A code nobody has translated yet still says which one it was: this is a product
                  with one user, and "access_denied" is worth more to him than a shrug. */}
              {MESSAGES[err] ? null : <span className="text-sm text-muted"> ({err})</span>}
            </p>
          ) : null}
          <button className="btn btn-solid text-lg px-6 py-4 self-start" type="submit">Send me the link</button>
          <Why label="No password?">Jollimo emails you a link. Press it and you are in. Nothing to make up or remember.</Why>
        </form>
      )}

      {/* The one thing somebody can look at without an account. A sign-in box is a wall to a person who
          has not decided yet, and the app is at its most convincing when you can see a plan. */}
      <p className="text-sm text-muted mt-8">
        Not sure yet?{" "}
        <Link className="hover:text-ink font-semibold" href="/sample">
          Look at a real plan first
        </Link>
        .
      </p>
      </div>
    </main>
  );
}
