import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { eventsFor, isForOthers } from "@/lib/events";

export const dynamic = "force-dynamic";

// The front page.
//
// It routes rather than renders, and now it routes on where the person actually is rather than on one
// answer for everybody. The rule is: LAND WHERE THE NEXT ACTION IS.
//
//   no events      the question, not a page whose only content is a link to the question. "Nothing
//                  here yet" plus a button was two steps where there is one.
//   one event      the thing itself. With a single trip, Your events is an interstitial between
//                  somebody and their trip — and with one event that is most people.
//   a few          the list, which is now a real choice rather than a formality.
//
// And WHERE IN the event depends on who it is for, which is the whole reason the way in asks. A trip of
// ours is a document to read: the Overview. An event arranged FOR other people is a job with things
// outstanding — nobody looking after it, nobody has answered — so that one opens on The Plan.
//
// The logo in the header still points at /events, so the list is never more than one press away, even
// for somebody this sends straight into their only event.
//
// The rest of this file is not routing. It catches a failed sign-in link: Supabase does not send a
// broken link to /auth/callback, it sends it to the project's Site URL with the reason in the query
// string, which is this page. Nothing used to read that, so an expired link looked exactly like a
// working one — you arrived here, were sent to your events, and were bounced to the login page with no
// explanation at all. The reason is in the hash as well, and a server cannot see a hash; it is in the
// query too, which is the half that can be read.
//
// It also forwards a code, for the same reason in reverse: Supabase matches the address it was given
// against its redirect allowlist exactly, and when it does not match it sends the sign-in to the
// project's Site URL instead — which is this page. So when the Site URL is the app itself, a refused
// redirect arrives here as /?code=... rather than at /auth/callback. Passing it on costs three lines
// and turns the Site URL from the thing that breaks sign-in into the thing that saves it.
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const code = one(params.error_code) ?? one(params.error);

  if (code) redirect(`/login?err=${encodeURIComponent(code)}`);

  const arrived = one(params.code);
  if (arrived) {
    const next = one(params.next);
    const to = next && next.startsWith("/") ? `&next=${encodeURIComponent(next)}` : "";
    redirect(`/auth/callback?code=${encodeURIComponent(arrived)}${to}`);
  }

  const session = await getSession();
  // Signed out: the way in, remembering where they were going. /sample is the one thing they can look
  // at without an account, and the sign-in page offers it.
  if (!session) redirect("/login?next=/events");

  const events = await eventsFor(session.account.id, session.email);
  if (events.length === 0) redirect("/start");

  if (events.length === 1) {
    const [only] = events;
    redirect(isForOthers(only) ? `/e/${only.id}/board` : `/e/${only.id}`);
  }

  redirect("/events");
}

/** A query parameter, whichever way it arrived. */
function one(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}
