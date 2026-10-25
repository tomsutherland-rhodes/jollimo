import type { Metadata } from "next";
import { EventTabs } from "@/components/planner/EventTabs";
import { committeeOf } from "@/lib/committee";
import { openEvent } from "@/lib/events";
import { joinUrl } from "@/lib/invitation";
import { looksLikeEmail, membersOf, normaliseEmail, ownerForEvent } from "@/lib/members";
import { moduleFor } from "@/lib/modules";
import { mailReady } from "@/lib/mail";
import { eventMetadata } from "@/lib/planner/meta";
import { canWrite, openForEdit } from "@/lib/planner/edit";
import { pressPath } from "@/lib/planner/press";
import { awaitingPeople } from "@/lib/planner/answers";
import { tripFor } from "@/lib/planner/fromEvent";
import { ROLE_LABELS, roleList, rolesHeldBy } from "@/lib/planner/roles";
import { groupMembers, rosterFor } from "@/lib/planner/sets";
import { addGroup, addPerson, coopt, invite, inviteFromRoster, remove, removeGroup, saveAreas, saveRoster, sendInvitation, setOffice, uncoopt } from "./actions";

// The people page — one page, four cards, in answering order: who is coming, who is on what, how the
// money groups them, and who can get in.
//
// These used to live in two places — the roster and the groups on the editor, the access here —
// which made "who is on this trip" a tour of the app. They are questions about the same people, so
// they share a page now, and the roster, the areas and the groups belong to the plan: they are drawn
// for an event whose type has one to draw them from, and the access card is every event's.
//
// There are no read-only people. Somebody on this list can see the whole plan and change anything
// on it, which is the point — a trip two people are planning is not improved by one of them being
// unable to fix a restaurant booking.
//
// THE BUTTON THAT DOES NOTHING IS THIS PAGE'S OWN LESSON, and it is written down where the markup is
// rather than here: React rewrites the `name` of a submit button that carries a `formAction`, so a
// press has to be addressed by a form of its own and a hidden field, never by the button's own name.
// See the note under the roster.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "people");
}

/**
 * The id of the form one roster row's bridge press owns.
 *
 * A row's press needs a form of its own — the reason is under the roster's form — and a button can
 * only name it by id, so the id has to be made in one place: the button and the form must agree, or
 * the press is a button pointing at nothing.
 */
const putOnEventForm = (participantId: string) => `put-on-event-${participantId}`;

export default async function PeoplePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ invited?: string; err?: string; sent?: string; areas?: string; committee?: string; providerStatus?: string; providerMessage?: string; providerDetail?: string }>;
}) {
  const { id } = await params;
  const { invited, err, sent, areas, committee: committeeOpen, providerStatus, providerMessage, providerDetail } = await searchParams;


  const { event } = await openEvent(id);
  const mod = moduleFor(event.module);

  // the plan, when the event's type has one to write. openForEdit re-makes the entitlement check
  // openEvent just made, which is harmless, and redirects an event whose type does not declare the
  // editor surface — so it is only asked for where it would be answered. THIS IS NO LONGER TRAVEL'S
  // ALONE: who is on what belongs to every type that has a roster, so the roster card and the areas
  // beside it are drawn wherever there is a plan to draw them from. The list of types is
  // EDIT_SURFACE in lib/planner/edit.ts, which is the one place that decides it, rather than a second
  // copy of it here that would go stale the moment a fourth type was registered.
  const plan = mod && canWrite(mod.key, "plan") ? (await openForEdit(id)).pack : null;
  // Who is holding the plan up, from the same function the plan page counts with, so the two surfaces
  // cannot disagree about what is outstanding.
  const awaiting = new Map(
    (plan ? awaitingPeople(tripFor({ ...event, data: plan })) : []).map((row) => [row.personId, row.count]),
  );
  const roster = plan ? rosterFor(plan) : [];
  const planOwnsRoster = plan ? Array.isArray(plan.participants) : false;
  const names = new Map(roster.map((person) => [person.id, person.name]));
  const groups = plan?.groups ?? [];
  // Every role, in the order the app lists them, with whoever is on it: the thirteen the app knows
  // about whether or not anybody has taken them, and anybody's own words after those. See roles.ts.
  const roleHolders = plan ? roleList(plan, roster) : [];

  const [members, owner] = await Promise.all([membersOf(event.id), ownerForEvent(event.id)]);

  // Roster rows that are already on the event, matched by address — the two lists agreeing is
  // what this page is for, and this is where it is visible.
  const memberEmails = new Set(members.map((person) => normaliseEmail(person.email)));

  // The rows with an address to put on the event and not already there: the bridge, and the one
  // condition for it. Read once, because the button and the form that button submits have to agree
  // about which rows have one — a button pointing at a form that was not drawn is a press that does
  // nothing, which is the failure this whole card is written around.
  const bridgeable = new Set(
    roster
      .filter((person) => person.email && looksLikeEmail(person.email) && !memberEmails.has(normaliseEmail(person.email)))
      .map((person) => person.id),
  );

  // Whoever was just added, or whose row was asked about. This page keeps NO LINK to hand over —
  // see the card below and lib/members.ts: what used to be here was a Supabase sign-in link, which
  // meant anybody on the event could mint a session for any address they typed.
  const justAdded = invited ? members.find((person) => person.id === invited) : null;

  // The five offices, filled from the pack, and whoever was coopted for a skill.
  const committee = committeeOf({ committee: plan?.committee });

  // What a send came back as, in the words the action's result justifies. `sent` is the query the action
  // redirects with, so this is the page answering rather than a second story about what happened.
  const SENT_WORDS: Record<string, string> = {
    yes: "The email provider accepted the invitation request. Ask them to check their inbox and spam folder; provider acceptance does not guarantee delivery.",
    "not-configured": "Mail is not set up on this deployment, so nothing was sent.",
    refused: "The mail provider refused it — usually a key or a from-address. Nothing was sent.",
    failed: "The mail provider could not be reached, so nothing was sent.",
    "no-address": "That person has no address on the event, so there is nowhere to send it.",
    nobody: "That person is not on this event, so nothing was sent.",
  };

  return (
    <>
      <EventTabs event={event} mod={mod} current="people" />

      <div className="pl-wrap" style={{ paddingTop: "0.9rem", paddingBottom: "2rem" }}>
        <p className="eyebrow text-accent">This event</p>
        <h1 className="display text-5xl md:text-6xl mb-4">The people</h1>
        <p className="text-lg text-ink-soft mb-3" style={{ maxWidth: "38rem" }}>
          {plan
            ? "Add the people sharing this event. Shared costs are split between them. Invite someone to help plan from Share."
            : "Invite someone to help plan. They will be able to see and change the whole event."}
        </p>

        {sent ? (
          <>
            <p
              className={sent === "yes" ? "text-sm text-accent mb-2" : "text-sm text-late mb-2"}
              data-sent={sent}
              role="status"
            >
              {SENT_WORDS[sent] ?? "The invitation could not be sent."}
            </p>
            {/* THE PROVIDER BELONGS UNDER A SUMMARY, not in the sentence a person reads. "HTTP 422" is
                the thing that tells an organiser to check the key or the from-address, and it is noise
                to everybody else — so it is one press away rather than in the way. */}
            {providerStatus || providerDetail ? (
              <details className="text-sm text-muted mb-4" data-sent-detail>
                <summary style={{ cursor: "pointer" }}>Delivery details</summary>
                <p className="mt-1">
                  {providerStatus ? `The email provider answered HTTP ${providerStatus}.` : null}
                  {providerMessage ? ` Message ${providerMessage}.` : null}
                  {providerDetail ? ` ${providerDetail}.` : null}
                </p>
              </details>
            ) : null}
          </>
        ) : null}

        {justAdded ? (
          <section className="card mb-8" style={{ borderColor: "var(--color-accent)" }}>
            <h2 className="display-md text-2xl mb-2">{justAdded.name} is on the event</h2>

            <p className="text-ink-soft mb-3" style={{ maxWidth: "38rem" }}>
              Their address is on it, so the whole plan is theirs the moment they sign in with it. Tell
              them to go to <strong>jollimo.com</strong>, type <strong>{justAdded.email}</strong>, and
              press the link Jollimo emails them.
            </p>

            <p className="text-sm text-muted m-0" style={{ maxWidth: "38rem" }}>
              <strong>This page keeps no link to hand over, on purpose:</strong> a link that signs
              somebody in is a link that can be used as them. The letter does the handing over, and the
              letter holds nothing worth stealing.
            </p>

            <form action={sendInvitation} className="mt-4">
              <input type="hidden" name="eventId" value={event.id} />
              <input type="hidden" name="personId" value={justAdded.id} />
              <button className="btn btn-accent" type="submit" disabled={!mailReady()}>
                Send them the invitation
              </button>
            </form>

            {mailReady() ? null : (
              <p className="text-sm text-muted mt-2" style={{ maxWidth: "38rem" }}>
                Mail is not set up on this deployment, so nothing can be sent from here — tell them to
                sign in at jollimo.com with the address above.
              </p>
            )}
          </section>
        ) : null}

        {/* Who is coming — the plan's roster, and what every shared cost divides between. */}
        {plan ? (
          <section className="card mb-8" id="who">
            <h2 className="display-md text-2xl mb-1">Who is coming</h2>
            <p className="text-sm text-muted mb-4">
              {roster.length === 0
                ? "Add the people taking part. Any shared costs will be divided between them."
                : `${roster.length} ${roster.length === 1 ? "person" : "people"} sharing costs. A cost can include only some of them if needed.`}
            </p>

            <form action={saveRoster} className="flex flex-col gap-3">
              <input type="hidden" name="eventId" value={event.id} />

              {roster.map((person, i) => {
                const onEvent = person.email ? memberEmails.has(normaliseEmail(person.email)) : false;
                const press = pressPath(event.id, person.id);
                // What this person is on, and which of it the app has a word for. A role somebody
                // wrote themselves goes in the text box rather than being kept as one of the app's
                // own words, which is the whole reason the two controls are read as one answer.
                const held = rolesHeldBy(plan!, person.id);
                const own = held.filter((role) => !(ROLE_LABELS as readonly string[]).includes(role));
                return (
                  <div key={person.id} className="flex gap-2 flex-wrap items-center">
                    <input type="hidden" name="participantId" value={person.id} />
                    <input
                      className="field"
                      style={{ flex: "1 1 10rem" }}
                      name="participantName"
                      defaultValue={person.name}
                      placeholder={`Person ${i + 1}`}
                      aria-label={`Person ${i + 1}, name`}
                    />
                    <input
                      className="field"
                      style={{ flex: "1 1 15rem" }}
                      name="participantEmail"
                      type="email"
                      defaultValue={person.email ?? ""}
                      placeholder="Email, to let them in"
                      aria-label={`Person ${i + 1}, email`}
                    />
                    {bridgeable.has(person.id) ? (
                    <button className="btn btn-sm" type="submit" form={putOnEventForm(person.id)}>
                        Add as a planner
                      </button>
                    ) : null}
                    {onEvent ? <span className="pl-badge pl-badge-accent">On the event</span> : null}
                    <button
                      className="btn btn-sm"
                      type="submit"
                      name="removeParticipant"
                      value={i}
                      aria-label={`Take ${person.name} off the event`}
                    >
                      Remove
                    </button>

                    {/* WHAT THIS PERSON IS ON. The control sits on their row rather than on a card
                        of its own, because a role belongs to a person and a person can hold several —
                        the money AND the invitations is one ordinary pair of hands.

                        IT IS A TICK PER AREA RATHER THAN A PICKER, and that is not a preference: a
                        single select can only ever show one of the thirteen, so a person on two of
                        them would come back with the one the picker happened to choose and the other
                        would be silently dropped by the next save. A tick per area says exactly what
                        the plan holds, and the summary is the thirteen's own words rather than the
                        page's. Closed by default, the same disclosure the board opens for who's in
                        on a block, because fifty people's worth of thirteen ticks is not a page.

                        "Something else" is the door left open underneath, and it is the area of
                        LAST resort: a family really does have a Chief of the tongs, and the box is
                        what an app that only knew thirteen words could not say. */}
                    <details className="w-full" data-roles-of={person.id}>
                      <summary
                        className="text-sm text-muted"
                        style={{ cursor: "pointer" }}
                        aria-label={`What ${person.name} is on`}
                      >
                        {held.length ? `On ${held.join(", ")}` : "Not on anything yet"}
                      </summary>

                      <div className="pl-who-list mt-2">
                        {/* THE EVENT'S OWN AREAS, not the app's thirteen: one it renamed has to be
                            tickable under its new name, and one it took off must not be tickable at
                            all — a tick for an area the event does not have would put it back. */}
                        {roleHolders.map((area) => (
                          <label key={area.role} className="pl-who-one">
                            <input
                              type="checkbox"
                              name={`role-${person.id}`}
                              value={area.role}
                              defaultChecked={held.includes(area.role)}
                              aria-label={`${person.name}, ${area.role}`}
                            />
                            {area.role}
                          </label>
                        ))}
                      </div>

                      <div className="mt-2" style={{ maxWidth: "22rem" }}>
                        <label className="label" htmlFor={`roleOther-${person.id}`}>
                          Something else
                        </label>
                        <input
                          className="field"
                          id={`roleOther-${person.id}`}
                          name={`roleOther-${person.id}`}
                          defaultValue={own[0] ?? ""}
                          placeholder="Chief of the tongs"
                          maxLength={60}
                        />
                        <p className="text-sm text-muted mt-1" style={{ margin: 0 }}>
                          {own.length > 1
                            ? `Anything ticked above wins, and only one area can be in your own words. ${own.length} are written here now, so one of them would be lost by this save.`
                            : "For the areas the app has no word for. Anything ticked above wins, and one of your own at a time."}
                        </p>
                      </div>
                    </details>

                    {/* THE LINK THEY NEED, WHICH DEPENDS ON WHAT THEY ARE.
                        A planner is somebody who works on the plan: their link signs them in and opens it.
                        An answer link is for somebody who is coming along: it opens one page with their
                        own answers and nothing else. The page used to offer the answer link to everybody
                        on the roster, which for a co-organiser is a dead end — it opens a page that asks
                        them nothing ("nothing waiting on you"), because the questions are about blocks and
                        they are not on any. Choosing by role is the whole fix. */}
                    {onEvent && person.email ? (
                      <details className="w-full" data-planner-link={person.email}>
                        <summary className="text-sm text-muted" style={{ cursor: "pointer" }}>
                          Their link — {person.name}, to help plan
                        </summary>
                        <p className="text-sm mt-2 mb-1" style={{ wordBreak: "break-all" }}>
                          <code>{joinUrl(event.id, person.email)}</code>
                        </p>
                        <p className="text-sm text-muted" style={{ maxWidth: "28rem" }}>
                          Send it to {person.name} however you talk to them. It signs them in as{" "}
                          {person.email} and opens the whole plan — they can change it, because they are on
                          it. The address is what lets them in, so it is the address you added that has to
                          be theirs.
                        </p>
                      </details>
                    ) : null}

                    {press ? (
                      <details className="w-full" data-person={person.name}>
                        <summary
                          className="text-sm text-muted"
                          style={{ cursor: "pointer" }}
                          aria-label={`Their answer link for ${person.name}`}
                        >
                          {/* The name is on the label, not just in the aria-label. Every row offers the
                              same words, and the rows are a list of people: handing somebody the wrong
                              one is a copy from the line above, and the guest is the one who finds out.
                              "Their link — You" is the pair of facts that stops it. */}
                          Their answer link — {person.name}
                          {awaiting.get(person.id) ? (
                            <span className="text-late" data-awaiting={person.id}>
                              {" "}
                              · {awaiting.get(person.id)} to answer
                            </span>
                          ) : null}
                        </summary>
                        <p className="text-sm mt-2 mb-1" style={{ wordBreak: "break-all" }}>
                          <code>{press}</code>
                        </p>
                        <p className="text-sm text-muted" style={{ maxWidth: "28rem" }}>
                          For what they are coming to: one page, their own answers, and nothing else about
                          the plan. If they would rather somebody answered for them, send them{" "}
                          <code>{press}?as=proxy</code> instead, and the plan records that it was not their
                          own press.
                        </p>
                      </details>
                    ) : null}
                  </div>
                );
              })}

              <div className="flex gap-3 flex-wrap items-center rule-top pt-4">
                <button className="btn" type="submit" formAction={addPerson}>
                  Add somebody
                </button>
                <button className="btn btn-accent" type="submit">
                  Save who is coming
                </button>
              </div>

              <details className="text-sm text-muted mt-4">
                <summary style={{ cursor: "pointer" }}>Advanced people settings</summary>
                <p className="mt-2">
                Taking somebody off takes them out of every group, every line they were on and whatever
                they were on an area for, rather than leaving their name against work nobody is doing.
                An email on a row is optional — it is what the{" "}
                <strong>Add as a planner</strong> button needs, and nothing else reads it. The
                two boxes under each name are what that person is on: one of the app&rsquo;s own
                words, or an area in your own words, and both are saved by the same press as the name.
                </p>
              </details>
            </form>

            {/* THE ROW'S OWN FORM FOR THE ONE PRESS THAT BELONGS TO A SINGLE ROW.
                Every other press on this card is about the list, so the list's form is the right home
                for it. "Put them on the event" is about one person, and from inside that form it
                cannot say which one. A submit button's own name and value DO reach an action — the
                Remove above has always worked that way — but React REPLACES the name of a button that
                also carries a `formAction`, because that name is how it encodes which action to run.
                So `<button formAction={inviteFromRoster} name="invite" value={person.id}>` arrived
                with no `invite` field at all, `formData.get("invite")` was always empty, and the press
                did nothing — in a browser and with scripts off alike. A hidden marker is no better
                either: it posts with EVERY submit the roster's form makes, and every row's would
                arrive at once. So the row gets a form of its own, holding the one thing that
                identifies it, and the button in the row names it with `form=`. The list's form cannot
                hold it, because a form cannot be nested inside a form. One submitter per form here,
                so nothing can be confused with anything. */}
            {roster
              .filter((person) => bridgeable.has(person.id))
              .map((person) => (
                <form key={person.id} id={putOnEventForm(person.id)} action={inviteFromRoster} hidden>
                  <input type="hidden" name="eventId" value={event.id} />
                  <input type="hidden" name="participantId" value={person.id} />
                </form>
              ))}
          </section>
        ) : null}

        {/* Who is on what. A role is one person and one area for the whole event — Sue carries the
            money, Pete runs the fire — and it sits ABOVE the blocks rather than beside them: the
            blocks in an area have their own owners, one person each, on the plan, and a role is who
            to ask about the area. It is not a committee: no meetings, no terms, nobody seconding
            anything, and no word in here that belongs to one.
            EVERY ROLE IS DRAWN WHETHER OR NOT ANYBODY IS ON IT, because the ones nobody has taken
            are the ones that go wrong — and "Nobody looking after it yet" is the same thing the board
            already says about a block nobody has taken on. */}
        {plan ? (
          // OPEN WHEN ASKED. The areas editor lives in here, and a save of it redirects back with
          // ?areas=1: without that, the person who just renamed an area comes back to a closed box and
          // cannot tell whether anything happened.
          <details className="card mb-8" id="roles" open={areas === "1"}>
            <summary className="display-md text-2xl" style={{ cursor: "pointer" }}>Who is looking after what?</summary>
            <div className="mt-3">
            <p className="text-sm text-muted mb-4">
              {roster.length === 0
                ? "Add people above first. Then you can say who is handling each area."
                : "Choose someone to be the contact for an area. This is optional; individual plan items can have their own person too."}
            </p>

            {roleHolders.length ? (
              <ul className="flex flex-col gap-2" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {roleHolders.map((held) => (
                  <li
                    key={held.role}
                    className="flex items-baseline gap-3 flex-wrap"
                    data-role={held.role}
                    data-on={held.person ? "somebody" : "nobody"}
                  >
                    <span className="font-semibold" style={{ minWidth: "9rem" }}>
                      {held.role}
                    </span>
                    {held.person ? (
                      <>
                        <span className="pl-badge pl-badge-accent">{held.person.name}</span>
                        {held.fixed ? null : <span className="text-sm text-muted">their own words</span>}
                      </>
                    ) : (
                      <span className="text-sm text-muted">Nobody looking after it yet</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">This event has no areas yet — add one below.</p>
            )}

            {/* The areas themselves: renamed, taken off, or one more. The app offers thirteen as a
                starting point and an event is not obliged to want them — a reception has no fire and no
                kids. Nothing refers to an area by name except the record, so this moves no figure. */}
            <details className="rule-top mt-6 pt-4" data-areas>
              <summary className="text-sm text-muted" style={{ cursor: "pointer" }}>
                These areas — rename one, or take one off
              </summary>

              <form action={saveAreas} className="mt-3">
                <input type="hidden" name="eventId" value={event.id} />
                <p className="text-sm text-muted mb-3" style={{ maxWidth: "44rem" }}>
                  The thirteen are a starting point rather than a rule. Rename one to whatever your
                  event calls it, and take off the ones it does not have. Renaming moves nothing and
                  takes nobody off: it is the same area with different words.
                </p>

                <div className="flex flex-col gap-2">
                  {roleHolders.map((held, i) => (
                    <div key={held.role} className="flex items-center gap-3 flex-wrap" data-area-row={held.role}>
                      <input type="hidden" name={`areaOld-${i}`} value={held.role} />
                      <input
                        className="field"
                        name={`areaName-${i}`}
                        defaultValue={held.role}
                        aria-label={`What this event calls ${held.role}`}
                        maxLength={60}
                        style={{ maxWidth: "18rem" }}
                      />
                      <label className="flex items-center gap-2 text-sm text-muted">
                        <input type="checkbox" name={`areaDrop-${i}`} />
                        Remove
                      </label>
                    </div>
                  ))}
                </div>

                <div className="mt-4" style={{ maxWidth: "18rem" }}>
                  <label className="label" htmlFor="new-area">
                    One more area
                  </label>
                  <input className="field" id="new-area" name="newArea" placeholder="Speeches" maxLength={60} />
                </div>

                <button className="btn btn-accent mt-4" type="submit">
                  Save the areas
                </button>
              </form>
            </details>

            <p className="text-sm text-muted mt-4" style={{ maxWidth: "44rem" }}>
              A role is not a cost and not a block: putting somebody on one moves no figure and takes
              nothing off anybody else. It is also not the only way to say who is doing something —
              any block on the plan can have somebody looking after it, and that is the pair of hands
              for one thing rather than the person answerable for an area.
            </p>
            </div>
          </details>
        ) : null}

        {/* Groups of people — custom configurations of the roster, whose lines on the money page
            add up to a budget of their own. Only a plan that names its people can have groups. */}
        {plan && planOwnsRoster ? (
          <details className="card mb-8" id="groups">
            <summary className="display-md text-2xl" style={{ cursor: "pointer" }}>Custom cost-sharing groups</summary>
            <div className="mt-3">
            <p className="text-sm text-muted mb-4">
              Optional: make a named group, such as a room or a couple, to see their costs together on the money page.
            </p>

            {err === "group" ? (
              <p className="text-late mb-4">A group needs a name and at least one person.</p>
            ) : null}

            {groups.length ? (
              <ul className="flex flex-col gap-3 mb-6">
                {groups.map((group) => {
                  const memberIds = groupMembers(plan, group.id);
                  return (
                    <li key={group.id} className="flex items-baseline gap-3 flex-wrap">
                      <span className="pl-badge">
                        {memberIds.length} {memberIds.length === 1 ? "person" : "people"}
                      </span>
                      <span className="font-semibold">{group.name}</span>
                      <span className="text-sm text-muted">
                        {memberIds.map((memberId) => names.get(memberId) ?? memberId).join(", ")}
                      </span>
                      <form action={removeGroup} className="ml-auto">
                        <input type="hidden" name="eventId" value={event.id} />
                        <input type="hidden" name="groupId" value={group.id} />
                        <button className="btn btn-sm" type="submit">
                          Remove
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted mb-6">
                None yet. The people are above; this is where they get combined.
              </p>
            )}

            <form action={addGroup} className="flex flex-col gap-4">
              <input type="hidden" name="eventId" value={event.id} />

              <div>
                <label className="label" htmlFor="groupName">
                  Name
                </label>
                <input
                  className="field"
                  id="groupName"
                  name="groupName"
                  placeholder="Room 1"
                  required
                  maxLength={60}
                />
              </div>

              <div>
                <span className="label">Who is in it</span>
                <div className="pl-who-list">
                  {roster.map((person) => (
                    <label key={person.id} className="pl-who-one">
                      <input type="checkbox" name="memberId" value={person.id} />
                      {person.name}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <button className="btn btn-accent self-start" type="submit">
                  Add this group
                </button>
              </div>
            </form>
            </div>
          </details>
        ) : null}

        {/* Who can get in. */}
        <section className="card">
            <h2 className="display-md text-2xl mb-4">Planners</h2>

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
                <div className="ml-auto flex gap-2 items-center flex-wrap">
                  {/* The letter that gets them in. Nothing secret in it, so it can be pressed again if
                      the first one went to a spam folder — and it is offered only for somebody who has
                      not signed in, because an invitation to somebody already here is noise. */}
                  {!person.userId && mailReady() ? (
                    <form action={sendInvitation}>
                      <input type="hidden" name="eventId" value={event.id} />
                      <input type="hidden" name="personId" value={person.id} />
                  <button className="btn btn-sm" type="submit">
                    Resend email invitation
                      </button>
                    </form>
                  ) : null}
                  <form action={remove}>
                    <input type="hidden" name="eventId" value={event.id} />
                    <input type="hidden" name="personId" value={person.id} />
                    <button className="btn btn-sm" type="submit">
                      Remove
                    </button>
                  </form>
                </div>
              </li>
            ))}

            {members.length === 0 ? (
              <li className="text-muted">Nobody else yet. It is just you.</li>
            ) : null}
          </ul>

          <div className="rule-top mt-6 pt-6">
            <h3 className="display-md text-2xl mb-2">Add a planner</h3>
            <p className="text-ink-soft mb-4" style={{ maxWidth: "38rem" }}>
              They do not need an account made by you: type the address they will use and the whole
              plan is theirs the moment they sign in with it.{" "}
              {mailReady()
                ? "Jollimo emails them the invitation, and they sign in with that same address."
                : "Mail is not set up on this deployment, so send them the address below — signing in with the address you added is what lets them in."}
            </p>

            {/* THE ADDRESS ITSELF. It was only inside the invitation email, so on a deployment without
                mail the one thing needed to let somebody in was the one thing the page would not say.
                One per planner who has not signed in yet, each naming the address they were added with:
                the sign-in page prefills it, and — the case that was failing — tells somebody already
                signed in as another person to switch rather than bouncing them to their own empty list. */}
            <div className="text-sm mb-4" data-join-link>
              {members.some((person) => !person.userId && person.email) ? (
                <ul className="flex flex-col gap-1" style={{ listStyle: "none", padding: 0 }}>
                  {members
                    .filter((person) => !person.userId && person.email)
                    .map((person) => (
                      <li key={person.id} style={{ wordBreak: "break-all" }}>
                        <span className="text-muted">{person.email}: </span>
                        <a href={joinUrl(event.id, person.email)}>{joinUrl(event.id, person.email)}</a>
                      </li>
                    ))}
                </ul>
              ) : (
                <p style={{ wordBreak: "break-all" }}>
                  <a href={joinUrl(event.id)}>{joinUrl(event.id)}</a>
                </p>
              )}
            </div>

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
          </div>
        </section>

        {/* THE COMMITTEE. A different question from the two cards above it, and the reason it is its own
            card: who can get in is access, who is on what is work, and this is governance — the five
            officers a fundraiser answers to, plus whoever was brought in because they can do something
            nobody on the committee can.

            One person holds one office (withOffice empties the other seat), because the characteristic
            failure of a small committee is the treasurer also being the chairman and nobody noticing. */}
        <details className="card mt-6" id="committee" open={committeeOpen === "1"}>
          <summary className="display-md text-2xl" style={{ cursor: "pointer" }}>Committee (optional)</summary>
          <div className="mt-3">
          <p className="text-sm text-muted mb-4" style={{ maxWidth: "40rem" }}>
            Assign event-wide roles if you need them. Most plans can leave this section alone.
          </p>

          <div className="flex flex-col gap-3">
            {committee.offices.map((office) => (
              <form key={office.key} action={setOffice} className="flex gap-3 flex-wrap items-center">
                <input type="hidden" name="eventId" value={event.id} />
                <input type="hidden" name="office" value={office.key} />
                <span style={{ flex: "1 1 11rem", fontWeight: 650 }}>{office.label}</span>
                <select
                  className="field"
                  name="personId"
                  defaultValue={office.personId}
                  aria-label={`${office.label}, who holds it`}
                  style={{ flex: "1 1 12rem", minHeight: 40 }}
                >
                  <option value="">Nobody yet</option>
                  {roster.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
                </select>
                <button className="btn btn-sm" type="submit" style={{ minHeight: 40 }}>
                  Save
                </button>
              </form>
            ))}
          </div>

          <div className="rule-top mt-6 pt-6">
            <h3 className="display-md text-xl mb-2">Coopted for a skill</h3>
            <p className="text-sm text-muted mb-3" style={{ maxWidth: "40rem" }}>
              Somebody brought in for what they can do — the sound, the licence, the design — with no office
              and no area of the plan.
            </p>

            {committee.coopted.length ? (
              <ul className="flex flex-col gap-2 mb-4" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {committee.coopted.map((person) => (
                  <li key={person.id} className="flex gap-3 items-center flex-wrap">
                    <span className="font-semibold">{person.name}</span>
                    <span className="text-sm text-muted">{person.skill}</span>
                    <form action={uncoopt} className="ml-auto">
                      <input type="hidden" name="eventId" value={event.id} />
                      <input type="hidden" name="id" value={person.id} />
                      <button className="btn btn-sm" type="submit">
                        Take them off
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : null}

            <form action={coopt} className="flex gap-3 flex-wrap items-end">
              <input type="hidden" name="eventId" value={event.id} />
              <div className="flex-[2] min-w-[12rem]">
                <label className="label" htmlFor="coopt-name">
                  Their name
                </label>
                <input className="field" id="coopt-name" name="name" required />
              </div>
              <div className="flex-[2] min-w-[12rem]">
                <label className="label" htmlFor="coopt-skill">
                  What for
                </label>
                <input className="field" id="coopt-skill" name="skill" placeholder="Sound and lighting" />
              </div>
              <button className="btn btn-sm btn-accent" type="submit" style={{ minHeight: 40 }}>
                Coopt them
              </button>
            </form>
          </div>
          </div>
        </details>
      </div>
    </>
  );
}
