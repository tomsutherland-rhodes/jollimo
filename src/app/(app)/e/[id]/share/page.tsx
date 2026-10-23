import type { Metadata } from "next";
import Link from "next/link";
import { EventTabs } from "@/components/planner/EventTabs";
import { eventMetadata } from "@/lib/planner/meta";
import { openEvent } from "@/lib/events";
import { joinUrl } from "@/lib/invitation";
import { membersOf, ownerForEvent } from "@/lib/members";
import { moduleFor } from "@/lib/modules";
import { mailReady } from "@/lib/mail";
import { invite, sendInvitation } from "../people/actions";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "share");
}

/** One clear place to choose how another person should join this event. */
export default async function SharePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ invited?: string; sent?: string; guestSent?: string; failed?: string; noAddress?: string; err?: string }>;
}) {
  const { id } = await params;
  const { invited, sent, guestSent, failed, noAddress, err } = await searchParams;
  const { event } = await openEvent(id);
  const mod = moduleFor(event.module);
  const [members, owner] = await Promise.all([membersOf(event.id), ownerForEvent(event.id)]);
  const justAdded = invited ? members.find((person) => person.id === invited) : null;
  const unsigned = members.filter((person) => !person.userId && person.email);

  return (
    <>
      <EventTabs event={event} mod={mod} current="share" />
      <div className="pl-wrap" style={{ paddingTop: "0.9rem", paddingBottom: "2rem", maxWidth: "54rem" }}>
        <p className="eyebrow text-accent">This event</p>
        <h1 className="display text-5xl md:text-6xl mb-4">Share {event.name}</h1>
        <p className="text-lg text-ink-soft mb-6" style={{ maxWidth: "42rem" }}>
          Add someone as a planner, or open the read-only itinerary to copy its address. If this event has
          a guest list, add guests and send RSVP invitations from the Guests page.
        </p>

        {err === "email" ? <p className="text-late" role="alert">Enter a valid email address.</p> : null}
        {sent ? <p className="text-sm text-accent" role="status">{sent === "yes" ? "Invitation sent." : "Invitation not sent — check that mail is set up."}</p> : null}
        {guestSent || failed || noAddress ? <p className="text-sm text-accent" role="status">{guestSent ?? "0"} guest invitations sent{failed ? `; ${failed} failed` : ""}{noAddress ? `; ${noAddress} without an email address` : ""}.</p> : null}

        <section className="card mb-5" id="help-plan">
          <h2 className="display-md text-2xl mb-2">Help plan</h2>
          <p className="text-ink-soft mb-4">They sign in with their own email address, then can see and change the whole plan.</p>
          <form action={invite} className="flex gap-3 flex-wrap items-end">
            <input type="hidden" name="eventId" value={event.id} />
            <div style={{ flex: "2 1 14rem" }}>
              <label className="label" htmlFor="share-email">Email address</label>
              <input className="field" id="share-email" name="email" type="email" required placeholder="friend@example.com" />
            </div>
            <div style={{ flex: "1 1 9rem" }}>
              <label className="label" htmlFor="share-name">Name (optional)</label>
              <input className="field" id="share-name" name="name" placeholder="Their name" />
            </div>
            <button className="btn btn-accent" type="submit">Add a planner</button>
          </form>
          {justAdded ? (
            <form action={sendInvitation} className="mt-3">
              <input type="hidden" name="eventId" value={event.id} />
              <input type="hidden" name="personId" value={justAdded.id} />
              <button className="btn btn-sm" type="submit" disabled={!mailReady()}>
                Send {justAdded.name} an email invitation
              </button>
              {!mailReady() ? <p className="text-sm text-muted">Email is not configured here. They can sign in at Jollimo with {justAdded.email}.</p> : null}
            </form>
          ) : null}
          {!mailReady() ? <p className="text-sm text-muted mt-3">Email is not configured here. Add a planner and ask them to sign in with the email address you entered.</p> : null}

          {/* THE JOIN LINK. It was only ever inside the invitation letter, and that letter cannot be sent
              on a deployment without mail — so the one thing an organiser needs in order to let somebody
              in was the one thing the page did not show.

              IT NAMES THE ADDRESS, because the address is the whole key: the sign-in page can prefill it,
              say whose link this is, and — the case that was failing — tell somebody already signed in as
              a different person to switch, instead of bouncing them to their own empty list. A link with
              no address still works, but it cannot explain itself. */}
          <div className="mt-4" data-join-link>
            <p className="text-sm text-muted" style={{ marginBottom: "0.35rem" }}>
              Send them their own address below. Signing in with the email you added is what lets them in;
              the link carries it, so the sign-in page knows who it is for.
            </p>
            {unsigned.length ? (
              <ul className="flex flex-col gap-2" style={{ listStyle: "none", padding: 0 }} data-join-links>
                {unsigned.map((person) => (
                  <li key={person.id} className="flex gap-2 items-baseline flex-wrap">
                    <span className="text-sm" style={{ wordBreak: "break-all" }}>
                      <a href={joinUrl(event.id, person.email)}>{joinUrl(event.id, person.email)}</a>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm" style={{ wordBreak: "break-all" }}>
                <a href={joinUrl(event.id)}>{joinUrl(event.id)}</a>
              </p>
            )}
            <p className="text-sm text-muted mt-2" style={{ wordBreak: "break-all" }} data-join-link-plain>
              Without an address: <a href={joinUrl(event.id)}>{joinUrl(event.id)}</a>
            </p>
          </div>
          {unsigned.length ? (
            <div className="mt-4">
              <p className="text-sm text-muted mb-2">Waiting to join</p>
              <ul className="flex flex-col gap-2" style={{ listStyle: "none", padding: 0 }}>
                {unsigned.map((person) => (
                  <li key={person.id} className="flex gap-3 items-center flex-wrap">
                    <span>{person.name}</span><span className="text-sm text-muted">{person.email}</span>
                    {mailReady() ? <form action={sendInvitation}><input type="hidden" name="eventId" value={event.id} /><input type="hidden" name="personId" value={person.id} /><button className="btn btn-sm" type="submit">Resend invitation</button></form> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {owner ? <p className="text-xs text-muted mt-4">You are sharing as {owner.name}.</p> : null}
        </section>

        <section className="card" id="read-plan">
          <h2 className="display-md text-2xl mb-2">Let someone read the plan</h2>
          <p className="text-ink-soft mb-3">The itinerary is a read-only version of what you have planned.</p>
          <Link className="btn" href={`/e/${event.id}/itinerary`}>Open the itinerary</Link>
          <p className="text-sm text-muted mt-3">To send it, copy this address from your browser: <code>/e/{event.id}/itinerary</code>. Anyone with the address still needs to sign in and be added to the event.</p>
        </section>
      </div>
    </>
  );
}
