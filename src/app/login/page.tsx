import Link from "next/link";
import { Logo } from "@/components/Logo";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getSession, supabaseServer } from "@/lib/auth";
import { mailDiagnostic } from "@/lib/mail";
import { safeNext } from "@/lib/url";
import { requestSignInEmail } from "@/lib/signin-email";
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
  over_email_send_rate_limit: "Jollimo could not request a sign-in email right now. Please wait a little and try again.",
  provider_unavailable: "Jollimo could not reach its sign-in email service. Please try again later or ask the organiser for help.",
};

async function sendLink(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  // Where to land after the link is pressed. Kept in a cookie because the link itself must match the
  // allowed address exactly. Sanitised on the way IN rather than on the way out: a cookie is still a
  // value somebody could have set, and "//evil.com" passes a startsWith("/") check.
  const next = safeNext(String(formData.get("next") ?? "/"));
  // The address the link named, carried through so the "check your email" page still says whose link it
  // is and the form can be sent back to with the field filled.
  const expected = String(formData.get("for") ?? "")
    .trim()
    .toLowerCase();
  const carrier = expected ? `&for=${encodeURIComponent(expected)}` : "";
  if (!email) redirect(`/login?err=email&next=${encodeURIComponent(next)}${carrier}`);
  if (next !== "/") {
    const jar = await cookies();
    jar.set("jollimo_next", next, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
  }
  const result = await requestSignInEmail(email);
  if (!result.ok) {
    redirect(`/login?err=${encodeURIComponent(result.code)}&next=${encodeURIComponent(next)}&diag=1${carrier}`);
  }
  redirect(`/login?sent=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}&diag=1${carrier}`);
}

/**
 * Leave the account you are in, and come back to this link as the person it is for.
 *
 * The wrong-account notice needs a way OUT, not just a way to read the sentence: somebody who pressed a
 * planner's link while signed in as themselves is stuck unless the page offers to sign them out and
 * return them to the same link. The address rides along, so the form comes back prefilled and the note
 * about whose link it is stays on screen.
 */
async function signOutTo(formData: FormData) {
  "use server";
  const next = safeNext(String(formData.get("next") ?? "/"));
  const expected = String(formData.get("for") ?? "").trim().toLowerCase();
  const sb = await supabaseServer();
  await sb.auth.signOut();
  const query = new URLSearchParams({ next });
  if (expected) query.set("for", expected);
  redirect(`/login?${query.toString()}`);
}

export default async function Login({ searchParams }: { searchParams: Promise<{ sent?: string; err?: string; next?: string; diag?: string; for?: string }> }) {
  const { sent, err, next, diag, for: asked } = await searchParams;
  const safe = safeNext(next);
  // WHO THE LINK IS FOR. A planner's invitation names the address they were added with, so this page can
  // prefill it and say so. That is the difference between a link that works and a link that "doesn't
  // work": the invitee types their own address — not the one on the roster — signs in, is granted nothing,
  // and is bounced to an empty list without a word about why.
  const expected = String(asked ?? "").trim().toLowerCase();
  const session = await getSession();
  // Signed in already? Fine — unless it is the WRONG account, which is the ordinary case for somebody who
  // was added to a plan after they already had an account: they press the link, they are signed in as
  // themselves, and the plan is not theirs. Bouncing them to the event (which bounces them to /events)
  // hides the one fact they need.
  const wrongAccount = Boolean(session && expected && session.email?.toLowerCase() !== expected);
  if (session && !wrongAccount) redirect(safe);
  const delivery = diag === "1" ? mailDiagnostic() : null;
  return (
    <main className="min-h-screen px-6 md:px-20 py-16 max-w-6xl mx-auto w-full"><div className="max-w-xl">
      <Logo />
      <h1 className="display text-5xl md:text-6xl mt-16 mb-6">Sign in</h1>

      {wrongAccount ? (
        <div className="flex flex-col gap-3 mb-6" data-wrong-account>
          <p className="text-xl leading-relaxed">
            This link is for <b>{expected}</b>, but you are signed in as <b>{session?.email}</b>.
          </p>
          <p className="text-lg text-ink-soft">
            A link lets in one address: the one the organiser added. Sign in as {expected} and the plan
            opens.
          </p>
          <div className="flex gap-3 flex-wrap mt-2">
            <form action={signOutTo}>
              <input type="hidden" name="for" value={expected} />
              <input type="hidden" name="next" value={safe} />
              <button className="btn btn-accent text-lg px-6 py-3" type="submit">
                Sign in as {expected}
              </button>
            </form>
            <Link className="btn text-lg px-6 py-3" href={safe}>
              Carry on as {session?.email}
            </Link>
          </div>
        </div>
      ) : null}

      {expected && !session ? (
        <p className="text-lg text-ink-soft mb-4" data-link-for>
          This link is for <b>{expected}</b>. Sign in with that address and the plan is yours.
        </p>
      ) : null}
      {sent ? (
        <div className="flex flex-col gap-3">
          <p className="text-2xl leading-relaxed">Jollimo accepted the sign-in request. Check your email for the link.</p>
          <p className="text-lg text-ink-soft">Sent to {sent}. <Link href={`/login?next=${encodeURIComponent(safe)}`}>Wrong address?</Link></p>
          <Why label="Nothing arrived?">Wait two minutes. Look in junk or spam. Still nothing? Go back and type the address again, slowly. If this is an invited planner, ask the organiser to check the invitation&apos;s delivery status and try sending it again.</Why>
        </div>
      ) : (
        <form action={sendLink} className="flex flex-col gap-3">
          <input type="hidden" name="next" value={safe} />
          {expected ? <input type="hidden" name="for" value={expected} /> : null}
          <input type="hidden" name="diag" value="1" />
          <label className="label text-base" htmlFor="email">Your email address</label>
          {/* Prefilled from the link when it names an address: the invitation was made for that one, and a
              mistyped address is the quietest way for a link to "not work". */}
          <input
            id="email"
            name="email"
            type="email"
            required
            className="field text-xl py-4"
            autoComplete="email"
            placeholder="you@example.com"
            defaultValue={expected}
            autoFocus={!expected}
          />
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

      {delivery ? (
        <details className="mt-6 text-sm text-muted" data-mail-diagnostic>
          <summary style={{ cursor: "pointer" }}>Email delivery diagnostics</summary>
          <p className="mt-2" data-mail-mode={delivery.mode}>
            Delivery mode: {delivery.mode}. Sender configured: {delivery.fromConfigured ? "yes" : "no"}.
            {/* Which variable carried the key, never its value. The three-week version of this outage was a
                deployment with a working key under a name the app did not read — and nothing to see from
                outside except a mode saying "unconfigured" while the Vercel page looked configured. */}
            {delivery.keyFrom ? ` Key from: ${delivery.keyFrom}.` : ""}
            {delivery.endpoint ? ` Provider endpoint: ${delivery.endpoint}.` : ""}
            {sent ? " Supabase accepted the sign-in request; this does not confirm inbox delivery." : ""}
          </p>
          {err ? <p>Sign-in request error code: <code>{err}</code>.</p> : null}
        </details>
      ) : null}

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
