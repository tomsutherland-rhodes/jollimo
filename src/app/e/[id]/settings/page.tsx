import { loadEvent } from "@/lib/events";
import { EVENT_TYPES, EVENT_TYPE_LIST, FEE_FLAT_SGD } from "@/lib/knowledge";
import { CURRENCIES } from "@/lib/types";
import { PageTitle, Note, Notice } from "@/components/ui";
import { Submit } from "@/components/Submit";
import { deleteEvent, saveEvent, sendWeeklyNow, setTicketing } from "../actions";
import { committeeTitle } from "@/lib/committee";
import { wordsFor } from "@/lib/words";

export default async function Settings({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sure?: string }> }) {
  const { id } = await params;
  const { sure } = await searchParams;
  const b = await loadEvent(id);
  const people = wordsFor(b.event.type);
  return (
    <div className="flex flex-col gap-10 max-w-2xl">
      <PageTitle eyebrow="The event" title="Change the basics" />
      {!b.isOwner ? (
        <Notice>Only the organiser can change these. You can read them, and everything on this page is theirs to edit.</Notice>
      ) : null}
      <Note lead="Change the date and every due date moves with it.">
        The sentence on what it is for is the most important box on this page. It goes on the public page, the poster and the report, and if you cannot say it in a sentence nobody will come or give. Change the date and every due date moves with it. If it runs over more than one day, put the last day in Ends and the calendar will cover the lot. Change the headcount and redo the shopping list from the Shopping page. The fee stays as it was when you started.
      </Note>
      <form action={saveEvent.bind(null, id)} className="flex flex-col gap-5">
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" name="name" className="field" defaultValue={b.event.name} required />
        </div>
        <div>
          <label className="label" htmlFor="committeeName">What you call the people running it</label>
          <input id="committeeName" name="committeeName" className="field" defaultValue={b.event.committeeName ?? ""} maxLength={60} placeholder={committeeTitle(b.event)} />
          <p className="help mt-2">Leave it blank and Jollimo calls them the committee. Give them a name and the pages, the chat, the calendar and the emails use it.</p>
        </div>
        <div>
          <label className="label" htmlFor="type">Kind of event</label>
          <select id="type" name="type" className="field text-lg" defaultValue={b.event.type}>
            {EVENT_TYPE_LIST.map((t) => (
              <option key={t.key} value={t.key}>{t.name}</option>
            ))}
          </select>
          <p className="help mt-2">Changes how the event describes itself and which rules a rebuilt shopping list uses. It does not rewrite the steps you already have.</p>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label" htmlFor="date">Starts</label>
            <input id="date" name="date" type="date" className="field" defaultValue={b.event.date} required />
          </div>
          <div>
            <label className="label" htmlFor="endDate">Ends</label>
            <input id="endDate" name="endDate" type="date" className="field" defaultValue={b.event.endDate ?? ""} min={b.event.date} />
            <p className="help mt-2">Leave it blank if it is all one day. A show over three nights, or a fair over a weekend, goes here.</p>
          </div>
          <div>
            <label className="label" htmlFor="headcount">Roughly how many</label>
            <input id="headcount" name="headcount" type="number" min={1} className="field" defaultValue={b.event.headcount} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="place">Where</label>
          <input id="place" name="place" className="field" defaultValue={b.event.place} />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="startTime">Starts at</label>
            <input id="startTime" name="startTime" type="time" className="field" defaultValue={b.event.startTime ?? ""} />
            <p className="help mt-2">Goes on the invitation and the public page. Leave it blank if the day has no set start.</p>
          </div>
          <div>
            <label className="label" htmlFor="rsvpBy">Reply by</label>
            <input id="rsvpBy" name="rsvpBy" type="date" className="field" defaultValue={b.event.rsvpBy ?? ""} />
            <p className="help mt-2">The date {people.many} are asked to answer by. The caterer wants a number, so publish it.</p>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="purpose">What it is for, in one sentence</label>
          <input id="purpose" name="purpose" className="field" defaultValue={b.event.purpose} maxLength={300} placeholder="Say it plainly. This goes on the public page, the poster and the report." />
        </div>
        <div>
          <label className="label" htmlFor="target">Money target, if there is one</label>
          <input id="target" name="target" className="field num sm:w-60" inputMode="decimal" defaultValue={b.event.target ?? ""} placeholder={b.event.currency} />
          <p className="help mt-2">The report will say how close you got. Leave it blank for a party.</p>
        </div>
        <div>
          <label className="label" htmlFor="currency">Currency</label>
          <select id="currency" name="currency" className="field" defaultValue={b.event.currency}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <p className="help mt-2">Changes the unit for new money lines. Existing lines keep their original amounts.</p>
        </div>
        <label className="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" name="hot" className="w-5 h-5" defaultChecked={b.event.hotWeather} />
          <span>It will probably be hot</span>
        </label>
        <div className="text-sm text-muted">
          {EVENT_TYPES[b.event.type].name}. {FEE_FLAT_SGD ? `S$${FEE_FLAT_SGD}` : null}. Money in {b.event.currency}.
        </div>
        {!b.readOnly ? <Submit className="btn btn-solid self-start">Save</Submit> : null}
      </form>
      {/* The way back. Turning tickets off takes the ticket page out of the navigation and shuts the
          public shop, so the switch cannot live on that page: it lives here, with the event's other
          decisions, and it turns them back on again. */}
      {b.isOwner ? (
        <section className="flex flex-col gap-3 pt-6 border-t border-rule">
          <span className="eyebrow">Tickets</span>
          <p className="text-ink-soft">
            Selling tickets puts a shop on the event&apos;s public page and takes the money into your own Stripe account. Turn it off and the ticket page, the shop and every link to them go: {people.many}
            see nothing about tickets at all. Tickets already sold keep working, so the door and the check-in list are unaffected.
          </p>
          {b.event.ticketingOff ? <Notice>Tickets are off for this event.</Notice> : null}
          <form action={setTicketing}>
            <input type="hidden" name="event" value={id} />
            <input type="hidden" name="on" value={b.event.ticketingOff ? "1" : "0"} />
            <Submit className="btn btn-sm" busy="Saving&hellip;">{b.event.ticketingOff ? "Turn tickets back on" : "Turn tickets off"}</Submit>
          </form>
        </section>
      ) : null}

      <section className="flex flex-col gap-3 pt-6 border-t border-rule">
        <span className="eyebrow">The Monday email</span>
        <p className="text-ink-soft">Every Monday morning everyone on this event gets one email. One sentence on how it is going, and their things for the week, each with a link. Nobody has to remember to come and look.</p>
        <form action={sendWeeklyNow.bind(null, id)}>
          <button className="btn" type="submit">Send me this week&apos;s email now</button>
        </form>
      </section>
      {b.isOwner ? (
        <section className="flex flex-col gap-3 pt-6 border-t border-rule">
          <span className="eyebrow">Delete this event</span>
          {sure ? (
            <form action={deleteEvent.bind(null, id)} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="sure" value="yes" />
              <p className="text-late">Everything on it goes, the {people.many}, the money, the lot. There is no getting it back.</p>
              <button className="btn" type="submit" style={{ borderColor: "var(--color-late)", color: "var(--color-late)" }}>Yes, delete {b.event.name}</button>
            </form>
          ) : (
            <form action={deleteEvent.bind(null, id)}>
              <button className="btn" type="submit">Delete this event</button>
            </form>
          )}
        </section>
      ) : null}
    </div>
  );
}
