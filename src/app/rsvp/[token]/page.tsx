import type { Metadata } from "next";
import "@/components/planner/planner.css";
import { longDate } from "@/lib/dates";
import { toPlannerEvent } from "@/lib/events";
import { GUEST_RSVPS, isGuestRsvp, type GuestRsvp } from "@/lib/planner/types";
import { storedPlan } from "@/lib/planner/fromEvent";
import { readGuestToken } from "@/lib/planner/guestLink";
import { getStore } from "@/lib/store";
import { answerGuest } from "./actions";

// A guest's invitation, and the one question it asks.
//
// THE GUEST ACCOUNT PROBLEM, ON THE PAGE. A guest is somebody who was asked to come. They have no
// account, they should not need one to say yes, and the plan is not theirs to read — a party's plan has
// money on it and other people's names in it. So this page shows the invitation's own facts and asks the
// one question, and the link in their letter is the whole of their authority.
//
// Public, and it has to be: the middleware lets it through because it is not one of the app's own signed-in
// pages, and the token is what stands in for a session. It is marked noindex, because a page that answers
// for one person is not a page for a search engine to keep.

export const metadata: Metadata = {
  title: "Your invitation",
  robots: { index: false, follow: false },
};

const WORDS: Record<GuestRsvp, string> = {
  yes: "You are coming.",
  no: "You are not coming.",
  waiting: "You have not decided yet.",
};

const LABELS: Record<GuestRsvp, string> = {
  yes: "Yes — I'll be there",
  no: "No — I can't make it",
  waiting: "I'm not sure yet",
};

/** One page for every way a link can be wrong: a forgery, a stale one, and an event that has gone. */
function NotOurs() {
  return (
    <div className="pl-wrap" style={{ paddingTop: "3rem", maxWidth: "34rem" }}>
      <p className="eyebrow text-accent">Jollimo</p>
      <h1 className="display text-4xl mb-4">This link is not ours.</h1>
      <p className="text-ink-soft mb-3">
        It may have been mistyped, or the invitation it was made for may have been withdrawn. Ask whoever
        invited you to send it again — there is nothing to sign in to and nothing to install.
      </p>
      <p className="text-sm text-muted">
        Nothing has been changed, and nothing about you has been recorded.
      </p>
    </div>
  );
}

export default async function RsvpPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ saved?: string; err?: string }>;
}) {
  const { token } = await params;
  const { saved, err } = await searchParams;

  const identity = readGuestToken(token);
  if (!identity) return <NotOurs />;

  const store = await getStore();
  const row = await store.findOne("events", { id: identity.eventId });
  if (!row) return <NotOurs />;

  const event = toPlannerEvent(row);
  const pack = storedPlan(event);
  const guest = (pack.guests ?? []).find((one) => one.id === identity.guestId);
  if (!guest) return <NotOurs />;

  const account = await store.get("accounts", row.accountId);
  const host = account?.name?.trim() || "Your host";
  const answer = isGuestRsvp(guest.rsvp) ? guest.rsvp : "waiting";
  const when = event.endDate && event.endDate !== event.date
    ? `${longDate(event.date)} to ${longDate(event.endDate)}`
    : longDate(event.date);

  return (
    <div className="pl-wrap" style={{ paddingTop: "2.5rem", paddingBottom: "4rem", maxWidth: "38rem" }}>
      <p className="eyebrow text-accent">You are invited</p>
      <h1 className="display text-4xl md:text-5xl mb-3">{event.name}</h1>
      <p className="text-lg text-ink-soft mb-6">
        {host} would like you there.
      </p>

      <dl className="card mb-6" style={{ margin: 0 }}>
        <div className="flex gap-3 flex-wrap" style={{ marginBottom: "0.5rem" }}>
          <dt className="label" style={{ minWidth: "4rem", margin: 0 }}>
            When
          </dt>
          <dd style={{ margin: 0 }}>{when}</dd>
        </div>
        {event.place ? (
          <div className="flex gap-3 flex-wrap">
            <dt className="label" style={{ minWidth: "4rem", margin: 0 }}>
              Where
            </dt>
            <dd style={{ margin: 0 }}>{event.place}</dd>
          </div>
        ) : null}
      </dl>

      {saved ? (
        <p className="text-accent mb-4" data-answered={answer} role="status">
          Thank you — {WORDS[answer].toLowerCase()} You can change it any time with this link.
        </p>
      ) : null}
      {err === "answer" ? (
        <p className="text-late mb-4" role="status">
          Pick one of the three answers, and it will be recorded.
        </p>
      ) : null}

      <form action={answerGuest} className="flex flex-col gap-4" id="answer">
        <input type="hidden" name="token" value={token} />

        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label mb-2">Are you coming?</legend>
          <div className="flex flex-col gap-2">
            {GUEST_RSVPS.map((value) => (
              <label key={value} className="pl-choice" style={{ gap: "0.6rem" }}>
                <input type="radio" name="rsvp" value={value} defaultChecked={answer === value} />
                <span>{LABELS[value]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="label" htmlFor="diet">
            Anything the kitchen should know
          </label>
          <input
            className="field"
            id="diet"
            name="diet"
            defaultValue={guest.diet ?? ""}
            placeholder="Optional — vegetarian, no nuts, allergies"
            maxLength={200}
          />
        </div>

        <button className="btn btn-accent" type="submit" style={{ alignSelf: "flex-start" }}>
          Send my answer
        </button>
      </form>

      <p className="text-sm text-muted mt-6">
        This link answers for {guest.name} and nobody else. It is not an account: it cannot see the plan,
        the money, or anybody else&rsquo;s answer.
      </p>
    </div>
  );
}
