import Link from "next/link";
import { Logo } from "@/components/Logo";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getSession, isLocal, supabaseServer } from "@/lib/auth";
import { appUrl } from "@/lib/mail";
import { Why } from "@/components/ui";

export const dynamic = "force-dynamic";

// The first minute. Three sentences, one box, one button. The reasons are a tap away for anyone who wants them.

async function sendLink(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = String(formData.get("next") ?? "/");
  if (!email) redirect(`/welcome?err=email&next=${encodeURIComponent(next)}`);
  if (next.startsWith("/") && next !== "/") {
    const jar = await cookies();
    jar.set("jollimo_next", next, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
  }
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithOtp({
    email,
    // Carry the destination on the link as well as in the cookie above.
    options: { emailRedirectTo: `${appUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) redirect(`/welcome?err=${encodeURIComponent(error.message)}&next=${encodeURIComponent(next)}`);
  redirect(`/welcome?sent=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`);
}

// A dead link is the one thing that used to send someone round in a circle, so it gets a
// sentence of its own rather than the bare word "expired".
function errText(err: string): string {
  if (err === "email") return "Type your email first.";
  if (err === "expired") return "That link has already been used, or it has expired. A link works once. Type your email address below and I will send a fresh one.";
  if (err === "link") return "That link was not complete. Type your email address below and I will send a fresh one.";
  return err;
}

export default async function Welcome({ searchParams }: { searchParams: Promise<{ next?: string; sent?: string; err?: string }> }) {
  const { next, sent, err } = await searchParams;
  const session = await getSession();
  const safeNext = next && next.startsWith("/") ? next : "/";

  return (
    <main className="min-h-screen mx-auto max-w-6xl w-full">
      <header className="flex items-center justify-between px-6 md:px-20 py-6 border-b border-rule">
        <Logo />
      </header>

      <section className="px-6 md:px-20 pt-16 md:pt-24 pb-16 flex flex-col gap-8 max-w-3xl">
        <h1 className="display text-6xl md:text-8xl">Hello.</h1>
        <p className="text-2xl md:text-3xl leading-relaxed">Someone has asked you to help with an event. Jollimo shows you what to do. There is no password.</p>

        {session ? (
          <Link href={safeNext} className="btn btn-accent text-xl md:text-2xl px-8 py-5 self-start">Show me the event</Link>
        ) : isLocal() ? (
          <Link href={safeNext} className="btn btn-accent text-xl md:text-2xl px-8 py-5 self-start">Show me the event</Link>
        ) : sent ? (
          <div className="flex flex-col gap-3">
            <p className="text-2xl leading-relaxed">Now open your email. Press the link in the one from Jollimo.</p>
            <p className="text-lg text-ink-soft">Sent to {sent}. <Link href={`/welcome?next=${encodeURIComponent(safeNext)}`}>Wrong address?</Link></p>
          </div>
        ) : (
          <form action={sendLink} className="flex flex-col gap-3 max-w-md">
            <input type="hidden" name="next" value={safeNext} />
            <label className="label text-base" htmlFor="email">Type your email address</label>
            <input id="email" name="email" type="email" required className="field text-xl py-4" autoComplete="email" placeholder="you@example.com" autoFocus />
            {err ? <p className="text-late">{errText(err)}</p> : null}
            <button className="btn btn-accent text-xl px-8 py-4 self-start" type="submit">Send me the link</button>
          </form>
        )}

        <Why label="What happens next">
          <p>Jollimo emails you a link. Press it and you are signed in. No password to make up or remember. Use the same email address the organiser used for you.</p>
          <p className="mt-3">Then you will see the event, the days left, and a short list of things to do this week. Do the first one. Press Done. Come back next week and the list has moved on.</p>
        </Why>

        <Why label="If something goes wrong">
          <p>No email after two minutes? Look in junk or spam. Still nothing? Go back and type the address again, slowly.</p>
          <p className="mt-3">The link says it has expired? Ask for a new one. It is not a problem.</p>
          <p className="mt-3">Signed in but no event? You used a different email from the one the organiser has, or they have not put you in a seat yet. Ask them.</p>
          <p className="mt-3">Pressed something and not sure what happened? Nothing here is dangerous. Press Jollimo at the top left and you are back at the start.</p>
        </Why>
      </section>
    </main>
  );
}
