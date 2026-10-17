import type { Metadata } from "next";
import { EventTabs } from "@/components/planner/EventTabs";
import { openForEdit } from "@/lib/planner/edit";
import { guestCounts, guestsOf, plusOnesOf, rsvpOf } from "@/lib/planner/guests";
import { eventMetadata } from "@/lib/planner/meta";
import type { GuestRsvp } from "@/lib/planner/types";
import { moduleFor } from "@/lib/modules";
import { mailReady } from "@/lib/mail";
import { addGuest, removeGuest, saveGuests, sendGuestInvitations } from "./actions";

// The guest list — the page a party has and a trip does not.
//
// This is the module's own page rather than the app's, and the difference is visible in the nav: the
// party module declares it, travel does not declare it, and nothing about the engine changed to make
// that true. The data underneath is the engine's (`pack.guests`, see Guest in planner/types.ts),
// because an invitation is a fact about an event rather than a feature of a party.
//
// WHAT THIS PAGE IS CAREFUL ABOUT, and it is the whole reason it exists in this shape:
//
//   A GUEST IS NOT A PARTICIPANT. The People page's list — who is coming — is who the money divides
//   between. This list is who was asked. They are different lengths on purpose: forty guests and
//   four people paying is an ordinary party, and it is a wedding. So nothing here goes on the roster,
//   and nothing here has a share of anything.
//
//   THE COUNTS ARE THE POINT. Coming, still to answer, and heads to cater for: the three numbers a
//   host reads off a piece of paper and takes to a caterer. They are derived from the list on every
//   render rather than stored beside it, and the arithmetic is in guests.ts so it can be asserted
//   rather than trusted.
//
//   HEADS TO CATER FOR IS NOT A BUDGET LINE, and the page says so instead of pretending otherwise.
//   The engine's money is per person divided between the ROSTER. A caterer's R85 per head is against
//   the GUEST list. Those are two different numbers and this app refuses to conflate them: what is
//   on this page is the head count, and pricing the catering is a block on the party's plan, entered
//   as the total (or per person on the roster, which is the same thing when everybody is paying).
//   Making per-head-against-guests a cost of its own would be the second money model PRODUCT.md
//   forbids, so it is reported rather than built.
//
// ONE FORM PER ROW, which looks like more markup than the page needs and is not. Two facts about
// submits decide it and the first version of this page got both wrong. A hidden field posts with
// EVERY submit the form it is in makes, so a marker inside a list-wide form would make Save take the
// first guest off. And a submit button cannot be relied on to name its own row: a button's own name
// and value DO reach a server action, but React REPLACES the name of a button that also carries a
// `formAction` — the name is how it encodes which action to run, and it says so in the console — so
// `<button formAction={removeGuest} name="removeGuest" value={guest.id}>` arrives with no
// `removeGuest` field at all and the press does nothing. A form per row posts exactly one guest and
// nothing else, which is the one shape that says which row without ambiguity. (The rule was written
// down too broadly the first time — "a button's name never reaches an action" — and that cost a
// working Remove on the People page an afternoon of being thought broken. See people/page.tsx.) The three writes underneath are the ordinary server-action idiom — the
// form's own action, no formAction overrides — and every one of them goes through openForEdit() and
// savePlan(), which is what makes undo cover the guest list for free.
//
// Server-rendered forms only: adding, editing, answering and removing are all submits and the server
// re-renders. No client state anywhere.

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return eventMetadata(id, "guests");
}

/** The three answers, in the order a host reads them: yes, then the ones to chase, then no. */
const RSVP_LABEL: Record<GuestRsvp, string> = {
  yes: "Coming",
  waiting: "Still to answer",
  no: "Not coming",
};

const RSVP_ORDER: GuestRsvp[] = ["yes", "waiting", "no"];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default async function GuestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sent?: string; failed?: string; noAddress?: string }>;
}) {
  const { id } = await params;
  const { sent, failed, noAddress } = await searchParams;

  // openForEdit() is the plan's door: the session, the event, the right to write it, and the stored
  // plan the forms address by position. The module answers for the surface, which is how a party and
  // a trip can share one write without either of them answering for the other's pages.
  const { event, pack } = await openForEdit(id, "guests");
  const mod = moduleFor(event.module);

  const guests = guestsOf(pack);
  const counts = guestCounts(guests);

  return (
    <>
      <EventTabs event={event} mod={mod} current="guests" />

      <div className="pl-wrap" style={{ paddingTop: "1.8rem", paddingBottom: "5rem" }}>
        <p className="eyebrow text-accent">This event</p>
        <h1 className="display text-5xl md:text-6xl mb-4">The guests</h1>
        <p className="text-lg text-ink-soft mb-3" style={{ maxWidth: "42rem" }}>
          Who is invited — not who is paying. A guest is somebody who was asked: an answer, a note for
          the caterer, and whoever they are bringing. The people the money divides between are on the{" "}
          <strong>People</strong> page, and this list does not touch them.
        </p>

        {/* The counts a host actually wants, in the order they are wanted: how many are coming, how
            many are still to answer, and what to tell the caterer. */}
        <section className="card mb-8" id="counts" aria-label="The numbers">
          <ul className="pl-stat-grid" style={{ listStyle: "none", margin: 0, padding: 0, gap: "1rem" }}>
            <li className="pl-stat" data-count="coming">
              <span className="pl-stat-k">Coming</span>
              <span className="pl-stat-v" data-count-value>
                {counts.coming}
              </span>
              <span className="pl-stat-n">
                {counts.coming === 1 ? "guest has said yes" : "guests have said yes"}
              </span>
            </li>

            {/* The second number is the one that gets chased, so it does not include the people who
                have already answered either way. */}
            <li className="pl-stat" data-count="waiting">
              <span className="pl-stat-k">Still to answer</span>
              <span className="pl-stat-v" data-count-value>
                {counts.waiting}
              </span>
              <span className="pl-stat-n">
                {counts.waiting === 1 ? "guest has not replied" : "guests have not replied"}
              </span>
            </li>

            <li className="pl-stat" data-count="heads">
              <span className="pl-stat-k">Heads to cater for</span>
              <span className="pl-stat-v" data-count-value>
                {counts.heads}
              </span>
              <span className="pl-stat-n">
                {counts.plusOnes
                  ? `the ones coming, plus ${plural(counts.plusOnes, "plus-one")}`
                  : "the ones coming, plus whoever they bring"}
              </span>
            </li>
          </ul>

          <p className="text-sm text-muted mt-4" style={{ maxWidth: "46rem" }}>
            {counts.invited === 0
              ? "Nobody is on the list yet. Add the first name and the numbers start meaning something."
              : `${plural(counts.invited, "name")} on the list${
                  counts.declined ? `, ${counts.declined} of them not coming` : ""
                }.`}{" "}
            <strong>Heads to cater for counts only the people who have said yes</strong>, plus the
            plus-ones they are bringing — a number to hand a caterer is a commitment, and somebody who
            has not answered is not one. The waiting count is in the middle so that the number nobody
            has answered for is visible rather than folded in.
          </p>

          <p className="text-sm text-muted mt-3" style={{ maxWidth: "46rem" }}>
            This count is <strong>not a budget line</strong>. Catering is priced on the plan: a caterer
            quoting per head is one block on the Days page with that price on it, and it divides
            between the people on the People page, because that is who the money divides between.
            Guests never carry a share of anything.
          </p>
        </section>

        {/* THE INVITATION. A guest has no account, so the letter carries a signed link to a page that
            answers for that one guest and nothing else — no sign-in, no plan, no money. One press for
            the list: inviting a party IS the list, and forty presses would be a worse door than one. */}
        <section className="card" id="invitations" style={{ marginBottom: "1.4rem" }}>
          <h2 className="display-md text-2xl mb-1">Send the invitations</h2>
          <p className="text-ink-soft mb-3" style={{ maxWidth: "40rem" }}>
            Everybody with an address gets one letter: what it is, when, where, and a link that answers
            for them. No account and no password — they say whether they are coming, and anything the
            kitchen should know, and that is all the link can do.
          </p>

          <form action={sendGuestInvitations} className="flex gap-3 flex-wrap items-center">
            <input type="hidden" name="eventId" value={event.id} />
            <button className="btn btn-accent" type="submit" disabled={!mailReady()}>
              Send to everybody with an address
            </button>
            <span className="text-sm text-muted" style={{ flex: "1 1 18rem" }}>
              {mailReady()
                ? "A guest without an address is skipped — an address is optional on this list, and a name is enough to invite somebody by hand."
                : "Mail is not set up on this deployment, so nothing can be sent from here."}
            </span>
          </form>

          {sent || failed || noAddress ? (
            <p className="text-sm mt-3 mb-0" data-guests-sent={sent ?? "0"} role="status">
              {Number(sent ?? 0) > 0 ? `${sent} ${Number(sent) === 1 ? "invitation" : "invitations"} sent. ` : "Nothing was sent. "}
              {Number(failed ?? 0) > 0
                ? `${failed} could not be sent — try again, and check the mail settings if it keeps failing. `
                : ""}
              {Number(noAddress ?? 0) > 0
                ? `${noAddress} had no address on the list.`
                : ""}
            </p>
          ) : null}
        </section>

        <section className="card" id="guests">
          <h2 className="display-md text-2xl mb-1">Who is invited</h2>
          <p className="text-sm text-muted mb-4">
            {guests.length === 0
              ? "Nobody yet. The first row is below."
              : `${plural(guests.length, "guest")}, and every one of them answers for themselves.`}
          </p>

          <div className="pl-guest-list">
            <div className="pl-guest-head" aria-hidden="true">
              <span>Name</span>
              <span>Email</span>
              <span>Dietary note</span>
              <span>RSVP</span>
              <span>Plus-ones</span>
              <span />
            </div>

            {guests.map((guest, i) => {
              const rsvp = rsvpOf(guest);
              return (
                <form
                  key={guest.id}
                  action={saveGuests}
                  className="pl-guest-row"
                  data-guest={guest.name}
                >
                  <input type="hidden" name="eventId" value={event.id} />
                  <input type="hidden" name="guestId" value={guest.id} />

                  <input
                    className="field"
                    name="guestName"
                    defaultValue={guest.name}
                    placeholder={`Guest ${i + 1}`}
                    aria-label={`${guest.name}, name`}
                  />

                  <input
                    className="field"
                    name="guestEmail"
                    type="email"
                    defaultValue={guest.email ?? ""}
                    placeholder="Email, if you have it"
                    aria-label={`${guest.name}, email`}
                  />

                  <input
                    className="field"
                    name="guestDiet"
                    defaultValue={guest.diet ?? ""}
                    placeholder="Dietary note"
                    aria-label={`${guest.name}, dietary note`}
                  />

                  <select
                    className="field"
                    name="guestRsvp"
                    defaultValue={rsvp}
                    aria-label={`${guest.name}, RSVP`}
                    data-rsvp={rsvp}
                  >
                    {RSVP_ORDER.map((value) => (
                      <option key={value} value={value}>
                        {RSVP_LABEL[value]}
                      </option>
                    ))}
                  </select>

                  <span className="pl-guest-plus">
                    <span className="text-sm text-muted" aria-hidden="true">
                      plus
                    </span>
                    <input
                      className="field"
                      name="guestPlus"
                      type="number"
                      min="0"
                      max="10"
                      step="1"
                      defaultValue={plusOnesOf(guest) || ""}
                      placeholder="0"
                      aria-label={`${guest.name}, plus-ones`}
                    />
                  </span>

                  {/* Save is the row's own action, so what it writes is that row and nothing else.
                      Remove is the same form sent somewhere else, and the guest it takes off is
                      named by a hidden field — a button CANNOT name its own row, because React
                      replaces the name of a button that carries a formAction, which is the fact that
                      shaped this whole section. It is the guest's ID rather than their position, so
                      a page that has gone stale cannot take off the wrong person. */}
                  <span className="pl-guest-actions">
                    <input type="hidden" name="removeGuest" value={guest.id} />
                    <button className="btn btn-sm" type="submit">
                      Save
                    </button>
                    <button
                      className="btn btn-sm"
                      type="submit"
                      formAction={removeGuest}
                      aria-label={`Take ${guest.name} off the guest list`}
                    >
                      Remove
                    </button>
                  </span>
                </form>
              );
            })}
          </div>

          {/* One form for the list rather than a button per row: "Add a guest" is about the list, and
              it saves what is on the page on the way past, so a name typed on another row is not
              thrown away by asking for one more. */}
          <form action={addGuest} className="flex gap-3 flex-wrap items-center rule-top pt-4">
            <input type="hidden" name="eventId" value={event.id} />
            <button className="btn" type="submit">
              Add a guest
            </button>
          </form>

          <p className="text-sm text-muted mt-3" style={{ maxWidth: "44rem" }}>
            Emails are optional: the invitation goes to the addresses on this list and skips the rest, so
            a guest without one still belongs here. A dietary note is worth having — it is the one thing a
            caterer asks for that people forget to pass on.
            Plus-ones are heads rather than guests:{" "}
            <strong>one name here can be three people to cook for</strong>, and the number above counts
            them.
          </p>
          <p className="text-sm text-muted" style={{ maxWidth: "44rem" }}>
            Each row saves on its own, because a row is a form: <strong>Save</strong> writes that guest
            and leaves the others alone. A row left completely blank is dropped when it is saved rather
            than stored as a guest with no name — <strong>Add a guest</strong> is a question, not a
            person. Every change here is one press from being undone: the way back is on the plan.
          </p>
        </section>
      </div>
    </>
  );
}
