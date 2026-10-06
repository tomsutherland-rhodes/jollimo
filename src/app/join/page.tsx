import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { Logo } from "@/components/Logo";
import { getStore } from "@/lib/store";
import { accessTo, isEventId } from "@/lib/events";
import { sessionForUser } from "@/lib/auth";
import { longDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

// The other end of a join link. See lib/join.ts for how the link is made.
//
// This is a page with a button rather than a route that verifies on the way in, and that is the
// whole point of it. WhatsApp, WeChat, Outlook and Gmail all fetch a link to build a preview or
// to scan it for spam, and a fetch is a GET. Verifying on GET spends the token before the person
// ever sees the link, so the one they then press is dead, and that reads as the link being
// broken. A GET here only draws a page. The token is spent when a human presses the button.
//
// Verifying needs no PKCE verifier cookie, so it works in whichever browser or app opened the
// link, and there is nothing to type: no address to get wrong, no password. One press.

function destination(asked: string | undefined): string {
  return asked && asked.startsWith("/") ? asked : "/";
}

async function join(formData: FormData) {
  "use server";
  const tokenHash = String(formData.get("token_hash") ?? "");
  const type = String(formData.get("type") ?? "magiclink") as EmailOtpType;
  const next = destination(String(formData.get("next") ?? "/"));
  // Annotated on purpose: TypeScript only knows a call never comes back when the function has an
  // explicit type, and the two guards below depend on that to narrow the user.
  const giveUp: (why: string) => never = (why) => redirect(`/welcome?err=${why}&next=${encodeURIComponent(next)}`);
  if (!tokenHash) giveUp("link");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // On your own machine there is no Supabase and no link to verify, so straight to the event.
  if (!url || !anon) redirect(next);

  const jar = await cookies();
  const sb = createServerClient(url, anon, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) jar.set(name, value, options);
        } catch {
          // Should not happen in a server action, and not worth failing the sign-in over.
        }
      },
    },
  });

  const { data, error } = await sb.auth.verifyOtp({ type, token_hash: tokenHash });
  const user = data.user;
  if (error || !user?.email) giveUp("expired");

  const session = await sessionForUser(user.id, user.email, (user.user_metadata?.name as string | undefined) ?? null);

  // Taken off the committee between the link being sent and pressed. Their own home page is a
  // kinder landing than a 404 on an event they can no longer see.
  const eventId = next.startsWith("/e/") ? next.split("/")[2] : "";
  if (isEventId(eventId) && !(await accessTo(eventId, session))) redirect("/");

  redirect(next);
}

export default async function Join({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string; next?: string }> }) {
  const { token_hash, type, next } = await searchParams;
  const safeNext = destination(next);

  // Name the event if the link says which one. It is the difference between a page that looks
  // like a gateway and one that looks like the invitation somebody actually sent.
  const eventId = safeNext.startsWith("/e/") ? safeNext.split("/")[2] : "";
  const store = await getStore();
  const event = token_hash && isEventId(eventId) ? await store.get("events", eventId) : null;

  return (
    <main className="min-h-screen mx-auto max-w-6xl w-full">
      <header className="flex items-center justify-between px-6 md:px-20 py-6 border-b border-rule">
        <Logo />
      </header>

      <section className="px-6 md:px-20 pt-16 md:pt-24 pb-16 flex flex-col gap-8 max-w-3xl">
        <h1 className="display text-6xl md:text-8xl">Hello.</h1>
        {token_hash ? (
          <>
            <p className="text-2xl md:text-3xl leading-relaxed">
              {event ? (
                <>You have been asked to help with <span className="font-medium">{event.name}</span>, on {longDate(event.date)}. Jollimo shows you what to do. There is no password.</>
              ) : (
                "Someone has asked you to help with an event. Jollimo shows you what to do. There is no password."
              )}
            </p>
            <form action={join}>
              <input type="hidden" name="token_hash" value={token_hash} />
              <input type="hidden" name="type" value={type ?? "magiclink"} />
              <input type="hidden" name="next" value={safeNext} />
              <button className="btn btn-accent text-xl md:text-2xl px-8 py-5" type="submit">Show me the event</button>
            </form>
            <p className="text-sm text-muted">
              Press it and you are in. Nothing to type, and nothing to remember. The button works once, so if you come
              back to this page later, ask whoever invited you for a fresh link.
            </p>
          </>
        ) : (
          <>
            <p className="text-2xl md:text-3xl leading-relaxed">That link was not complete, so there is nothing here to open.</p>
            <a href={`/welcome?err=link&next=${encodeURIComponent(safeNext)}`} className="btn btn-accent text-xl px-8 py-4 self-start">Ask for a new link</a>
          </>
        )}
      </section>
    </main>
  );
}
