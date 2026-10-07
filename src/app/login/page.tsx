import Link from "next/link";
import { Logo } from "@/components/Logo";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getSession, supabaseServer } from "@/lib/auth";
import { appUrl } from "@/lib/url";
import { Why } from "@/components/ui";

export const dynamic = "force-dynamic";

// A link that did not work lands back here carrying a code rather than a sentence. These are the two
// the callback can send, and the third is the page's own.
const MESSAGES: Record<string, string> = {
  email: "Type your email first.",
  expired: "That link has expired, or it has already been used once. Send yourself another one.",
  link: "That link was not complete. Send yourself another one.",
};

async function sendLink(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = String(formData.get("next") ?? "/");
  if (!email) redirect(`/login?err=email&next=${encodeURIComponent(next)}`);
  // Where to land after the link is pressed. Kept in a cookie because the link itself must match the allowed address exactly.
  if (next.startsWith("/") && next !== "/") {
    const jar = await cookies();
    jar.set("jollimo_next", next, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
  }
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithOtp({
    email,
    // Carry the destination on the link itself as well as in the cookie above, so opening the
    // email in a different browser still lands in the right place.
    options: { emailRedirectTo: `${appUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) redirect(`/login?err=${encodeURIComponent(error.message)}&next=${encodeURIComponent(next)}`);
  redirect(`/login?sent=${encodeURIComponent(email)}`);
}

export default async function Login({ searchParams }: { searchParams: Promise<{ sent?: string; err?: string; next?: string }> }) {
  const { sent, err, next } = await searchParams;
  const safeNext = next && next.startsWith("/") ? next : "/";
  const session = await getSession();
  if (session) redirect(safeNext);
  return (
    <main className="min-h-screen px-6 md:px-20 py-16 max-w-6xl mx-auto w-full"><div className="max-w-xl">
      <Logo />
      <h1 className="display text-5xl md:text-6xl mt-16 mb-6">Sign in</h1>
      {sent ? (
        <div className="flex flex-col gap-3">
          <p className="text-2xl leading-relaxed">Now open your email. Press the link in the one from Jollimo.</p>
          <p className="text-lg text-ink-soft">Sent to {sent}. <Link href={`/login?next=${encodeURIComponent(safeNext)}`}>Wrong address?</Link></p>
          <Why label="Nothing arrived?">Wait two minutes. Look in junk or spam. Still nothing? Go back and type the address again, slowly.</Why>
        </div>
      ) : (
        <form action={sendLink} className="flex flex-col gap-3">
          <input type="hidden" name="next" value={safeNext} />
          <label className="label text-base" htmlFor="email">Type your email address</label>
          <input id="email" name="email" type="email" required className="field text-xl py-4" autoComplete="email" placeholder="you@example.com" autoFocus />
          {err ? <p className="text-late">{MESSAGES[err] ?? err}</p> : null}
          <button className="btn btn-solid text-lg px-6 py-4 self-start" type="submit">Send me the link</button>
          <Why label="No password?">Jollimo emails you a link. Press it and you are in. Nothing to make up or remember.</Why>
        </form>
      )}
      </div>
    </main>
  );
}
