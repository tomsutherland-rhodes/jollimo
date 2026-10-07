import { loadEvent } from "@/lib/events";
import { appUrl, mailConfigured } from "@/lib/mail";
import { seatLabel } from "@/lib/seats";
import { FEE_FLAT_SGD } from "@/lib/knowledge";
import { PageTitle, Note, Notice, Why } from "@/components/ui";
import { addGuests, goLive, guestPatch, removeGuest, retryFeeAction, sendInvitations } from "../actions";
import { cap, wordsFor } from "@/lib/words";

export default async function Guests({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ fee?: string }> }) {
  const { id } = await params;
  const { fee } = await searchParams;
  const b = await loadEvent(id);
  const page = `${appUrl()}/p/${b.event.publicToken}`;
  const notInvited = b.guests.filter((g) => !g.invitedAt);
  const noReply = b.guests.filter((g) => g.invitedAt && !g.repliedAt);
  const coming = b.guests.filter((g) => g.coming).reduce((a, g) => a + g.partySize, 0);
  const notComing = b.guests.filter((g) => g.coming === false).length;
  const isOver = b.isOver;
  // What this gathering calls the people coming: guests, travellers, delegates. See lib/words.ts.
  const people = wordsFor(b.event.type);

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow={seatLabel(b.seats, "comms")} title={cap(people.many)} />

      {fee === "failed" || b.event.trialState === "read_only" ? (
        <Notice tone="warn">
          The fee could not be taken from the card on file, so the event did not go live and is read-only. {b.fee?.failure ? `Stripe said "${b.fee.failure}". ` : ""}
          {b.accountOwner ? (
            <form action={retryFeeAction} className="inline">
              <input type="hidden" name="event" value={id} />
              <button className="underline underline-offset-4" type="submit">Fix the card and try again</button>
            </form>
          ) : b.isOwner ? (
            <span>Only the organiser&apos;s own account can fix the card: it is their card being charged.</span>
          ) : null}
        </Notice>
      ) : null}

      {!b.event.isLive && !b.event.closedAt ? (
        <div className="flex flex-wrap items-center gap-4">
          {!b.readOnly && b.accountOwner ? (
            <form action={goLive}>
              <input type="hidden" name="event" value={id} />
              <button className="btn btn-accent" type="submit">Go live</button>
            </form>
          ) : b.isOwner && !b.readOnly ? (
            <p className="text-sm text-muted">Only the organiser&apos;s own account can take this live: it is the moment their fee is charged.</p>
          ) : null}
<Note lead={b.event.comped ? "Not live yet. Nothing is charged, the fee is waived." : `Not live yet. Going live charges the fee, S$${FEE_FLAT_SGD}.`}>
              Until the event is live, the public page shows a holding note. Going live publishes the page{b.event.comped ? "" : ` and charges the fee. S$${FEE_FLAT_SGD}`}. Sending the first invitations goes live for you. For a fair or a fundraiser with no list, press Go live and share the page.
          </Note>
        </div>
      ) : null}

      <div className="grid sm:grid-cols-4 gap-4">
        <div className="card flex flex-col gap-1"><span className="eyebrow">On the list</span><span className="display-md text-3xl num">{b.guests.length}</span></div>
        <div className="card flex flex-col gap-1"><span className="eyebrow">Invited</span><span className="display-md text-3xl num">{b.guests.length - notInvited.length}</span></div>
        <div className="card flex flex-col gap-1"><span className="eyebrow">Coming</span><span className="display-md text-3xl num">{coming}</span><span className="text-xs text-muted">people, counting partners and children</span></div>
        <div className="card flex flex-col gap-1"><span className="eyebrow">No reply yet</span><span className="display-md text-3xl num">{noReply.length}</span>{notComing ? <span className="text-xs text-muted">{notComing} can&apos;t come</span> : null}</div>
      </div>

      <div className="grid md:grid-cols-12 gap-10">
        <div className="md:col-span-8 flex flex-col gap-6">
          {!b.readOnly ? (
            <div className="flex flex-wrap gap-2">
              <form action={sendInvitations.bind(null, id)}>
                <input type="hidden" name="which" value="all" />
                <button className="btn btn-accent" type="submit" disabled={notInvited.length === 0}>
                  {notInvited.length === 0 ? "Everyone is invited" : `Send ${notInvited.length} invitation${notInvited.length === 1 ? "" : "s"}`}
                </button>
              </form>
              <form action={sendInvitations.bind(null, id)}>
                <input type="hidden" name="which" value="reminders" />
                <button className="btn" type="submit" disabled={noReply.length === 0}>Remind the {noReply.length} who have not replied</button>
              </form>
              {isOver ? (
                <form action={sendInvitations.bind(null, id)}>
                  <input type="hidden" name="which" value="thankyous" />
                  <button className="btn" type="submit">Send the thank-yous</button>
                </form>
              ) : null}
            </div>
          ) : null}

          <div className="rule-top">
            {b.guests.length === 0 ? <p className="py-6 text-muted">Nobody on the list yet. Add names on the right.</p> : null}
            {b.guests.map((g) => (
              <div key={g.id} className="flex flex-wrap gap-x-4 gap-y-2 items-center py-3 border-b border-rule text-sm">
                <div className="flex flex-col flex-1 min-w-[180px]">
                  <span className="font-medium text-base">{g.name}{g.partySize > 1 ? <span className="text-muted font-normal"> +{g.partySize - 1}</span> : null}</span>
                  <span className="text-muted">{g.email || "no email"}{g.note ? ` · ${g.note}` : ""}</span>
                </div>
                <span className={`font-medium ${g.coming ? "text-ink" : g.coming === false ? "text-muted line-through" : "text-muted"}`}>
                  {g.coming ? "Coming" : g.coming === false ? "Not coming" : g.invitedAt ? "No reply" : "Not invited"}
                </span>
                <div className="flex gap-1.5">
                  {g.coming === null && g.invitedAt ? (
                    <>
                      <form action={guestPatch.bind(null, id, g.id, "coming")}><button className="btn btn-sm" type="submit">Yes</button></form>
                      <form action={guestPatch.bind(null, id, g.id, "notComing")}><button className="btn btn-sm" type="submit">No</button></form>
                    </>
                  ) : null}
                  <form action={guestPatch.bind(null, id, g.id, "paid")}><button className={`btn btn-sm ${g.paid ? "btn-solid" : ""}`} type="submit">{g.paid ? "Paid" : "Unpaid"}</button></form>
                  {!b.readOnly && !g.invitedAt ? <form action={removeGuest.bind(null, id, g.id)}><button className="btn btn-sm" type="submit" aria-label="Remove">×</button></form> : null}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="md:col-span-4 flex flex-col gap-6">
          {!b.readOnly ? (
            <form action={addGuests.bind(null, id)} className="card flex flex-col gap-3">
              <span className="eyebrow">Add {people.many}</span>
              <textarea name="list" className="field" rows={6} required placeholder={"Sarah Dlamini, sarah@example.com, 3\nPeter Botha, peter@example.com"} />
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-solid" type="submit">Add</button>
                <button className="btn btn-accent" type="submit" name="invite" value="1">Add and invite</button>
              </div>
              <Why label="How to write the list">One {people.one} per line. Name, a comma, then the email. A number after that for partners and children. Add and invite sends the invitation straight away, and goes live if the event is not live yet.</Why>
            </form>
          ) : null}
          <div className="card flex flex-col gap-2">
            <span className="eyebrow">The event page</span>
            <p className="text-sm text-muted">{b.event.isLive ? "Live. Every invitation links here. Anyone with the link can see the details, and anyone on the list can say yes or no." : "Not live yet. Anyone opening this link sees a holding note until you go live."}</p>
            <a href={page} className="text-sm break-all" target="_blank" rel="noreferrer">{page}</a>
          </div>
          {!mailConfigured() ? (
            <Notice>Email is not connected yet, so invitations are written and logged under Messages but not sent. Copy the event page link into your own email or chat for now. When email is connected, they go out by themselves.</Notice>
          ) : null}
        </div>
      </div>
    </div>
  );
}
