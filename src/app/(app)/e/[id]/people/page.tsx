import type { Metadata } from "next";
import Link from "next/link";
import { EventTabs } from "@/components/planner/EventTabs";
import { openEvent } from "@/lib/events";
import { joinLink, membersOf, ownerForEvent } from "@/lib/members";
import { eventPath, moduleFor } from "@/lib/modules";
import { eventMetadata } from "@/lib/planner/meta";
import { invite, remove } from "./actions";

// Who is planning this.
//
// Not one of the travel module's pages: who is working on an event is true of every event, whatever
// its type, so this page is the app's and it works for an event whose type is not registered at all.
//
// There are no read-only people. Somebody on this list can see the whole plan and change anything on
// it, which is the point — a trip two people are planning is not improved by one of them being
// unable to fix a restaurant booking.
//
// This is NOT the plan's roster. That one is who is coming, it lives in the plan, and the editor is
// where it is written; the two lists are usually not the same people, which is why they are two.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "people");
}

export default async function PeoplePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ invited?: string; err?: string }>;
}) {
  const { id } = await params;
  const { invited, err } = await searchParams;

  const { event } = await openEvent(id);
  const [members, owner] = await Promise.all([membersOf(event.id), ownerForEvent(event.id)]);

  // The link for whoever was just added, made here rather than in the action so that a failure to
  // make one cannot lose the membership. See lib/members.ts.
  const justAdded = invited ? members.find((m) => m.id === invited) : null;
  const link = justAdded ? await joinLink(event.id, justAdded.email) : null;

  return (
    <>
      <EventTabs event={event} mod={moduleFor(event.module)} current="people" />

      <div className="pl-wrap" style={{ paddingTop: "1.8rem", paddingBottom: "5rem" }}>
        <p className="eyebrow text-accent">This event</p>
        <h1 className="display text-5xl md:text-6xl mb-4">Who is planning it</h1>
        <p className="text-lg text-ink-soft mb-3" style={{ maxWidth: "38rem" }}>
          Everybody here can see the whole plan and change anything on it. There is no half-way
          version of being on this list.
        </p>
        <p className="text-sm text-muted mb-10" style={{ maxWidth: "38rem" }}>
          Who can work on the event, which is not the same question as who is coming.{" "}
          <Link href={`${eventPath(event.id, "edit")}#who`} style={{ fontWeight: 650 }}>
            Who is coming
          </Link>{" "}
          is the plan&rsquo;s own list, and it is what the trip&rsquo;s costs are divided between.
        </p>

        {justAdded ? (
          <section className="card mb-8" style={{ borderColor: "var(--color-accent)" }}>
            <h2 className="display-md text-2xl mb-2">
              {justAdded.name} is on the event{link ? "" : " — but the link could not be made"}
            </h2>

            {link ? (
              <>
                <p className="text-ink-soft mb-4" style={{ maxWidth: "38rem" }}>
                  Send them this link. Pressing it signs them in, makes their account if they have
                  never been here, and lands them on this event. Copy the whole thing — it is one
                  long line.
                </p>
                <input
                  className="field"
                  readOnly
                  defaultValue={link}
                  aria-label={`The link to send ${justAdded.name}`}
                  style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.82rem" }}
                />
                <p className="text-sm text-muted mt-3" style={{ maxWidth: "38rem" }}>
                  It works in whatever browser it is opened in, including a phone, and it is good
                  until it is used once. <strong>Jollimo cannot email it for you yet</strong> — there
                  is no mail service wired up, which is why this is a link to hand over rather than a
                  button that sends it.
                </p>
              </>
            ) : (
              <p className="text-ink-soft">
                {justAdded.email} is on the event, so they will see it as soon as they sign in with
                that address. Making their personal link failed — reload this page and it will be
                tried again.
              </p>
            )}
          </section>
        ) : null}

        <section className="card mb-8">
          <h2 className="display-md text-2xl mb-4">On this event</h2>

          <ul className="flex flex-col gap-3">
            {owner ? (
              <li className="flex items-baseline gap-3 flex-wrap">
                <span className="pl-badge pl-badge-accent">Owner</span>
                <span className="font-semibold">{owner.name}</span>
                <span className="text-sm text-muted">{owner.email}</span>
              </li>
            ) : null}

            {members.map((person) => (
              <li key={person.id} className="flex items-baseline gap-3 flex-wrap">
                <span className="pl-badge">{person.userId ? "Signed in" : "Invited"}</span>
                <span className="font-semibold">{person.name}</span>
                <span className="text-sm text-muted">{person.email}</span>
                <form action={remove} className="ml-auto">
                  <input type="hidden" name="eventId" value={event.id} />
                  <input type="hidden" name="personId" value={person.id} />
                  <button className="btn btn-sm" type="submit">
                    Remove
                  </button>
                </form>
              </li>
            ))}

            {members.length === 0 ? (
              <li className="text-muted">Nobody else yet. It is just you.</li>
            ) : null}
          </ul>
        </section>

        <section className="card">
          <h2 className="display-md text-2xl mb-2">Add somebody</h2>
          <p className="text-ink-soft mb-4" style={{ maxWidth: "38rem" }}>
            They do not need an account. Type the address they will use, and you will get a link to
            send them.
          </p>

          <form action={invite} className="flex gap-3 flex-wrap items-end">
            <input type="hidden" name="eventId" value={event.id} />

            <div className="flex-[3] min-w-[16rem]">
              <label className="label" htmlFor="email">
                Their email address
              </label>
              <input
                className="field"
                id="email"
                name="email"
                type="email"
                required
                placeholder="them@example.com"
                aria-describedby={err === "email" ? "email-err" : undefined}
              />
              {err === "email" ? (
                <p className="text-sm text-late mt-1" id="email-err">
                  That does not look like an email address.
                </p>
              ) : null}
            </div>

            <div className="flex-[2] min-w-[11rem]">
              <label className="label" htmlFor="name">
                What to call them
              </label>
              <input className="field" id="name" name="name" placeholder="Optional" />
            </div>

            <button className="btn btn-accent" type="submit">
              Add them
            </button>
          </form>
        </section>
      </div>
    </>
  );
}
