import { notFound, redirect } from "next/navigation";
import { getStore, now } from "@/lib/store";
import { EVENT_TYPES } from "@/lib/knowledge";
import { eventEntry } from "@/lib/calendar";
import { googleUrl, outlookUrl } from "@/lib/ics";
import { dateRange, longDate, clockTime, daySpan, shortDate } from "@/lib/dates";
import { activityGoing, dayDate, dayOf, orderTitle, perHead, sectionIsPublic, sectionsFor } from "@/lib/order";
import { cap, wordsFor } from "@/lib/words";
import { Submit } from "@/components/Submit";
import { logReply } from "@/lib/mail";
import { ticketsSellableIn } from "@/lib/ticketing";
import { fmt, planTotals, tierCurrency } from "@/lib/money";
import { headerStyle, iconFor } from "@/lib/look";

export const dynamic = "force-dynamic";

// The public event page. Anyone with the link sees it. A guest with their own link answers on it.
// Only what a guest needs: what, when, where, who's hosting, and how to reply.
// Everything else (budget, running order, committee) is for the organiser's pages only.

async function rsvp(token: string, formData: FormData) {
  "use server";
  const store = await getStore();
  const event = await store.findOne("events", { publicToken: token });
  if (!event) notFound();
  // The page refuses to draw before go-live, but the action accepted a reply anyway, so a link
  // sent out early could still collect answers. Send them to the holding note instead.
  if (!event.isLive) redirect(`/p/${token}`);
  const g = String(formData.get("g") ?? "");
  const answer = String(formData.get("answer") ?? "");
  const partySize = Math.max(1, parseInt(String(formData.get("partySize") ?? "1"), 10) || 1);
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  const guest = g ? await store.findOne("guests", { token: g }) : null;
  if (!guest || guest.eventId !== event.id) redirect(`/p/${token}?done=unknown`);
  const coming = answer === "yes";
  await store.update("guests", guest.id, { coming, partySize: coming ? partySize : guest.partySize, note, repliedAt: now() });
  await logReply(event.id, guest.name, guest.email, coming ? `${guest.name} is coming` : `${guest.name} can't come`, `${coming ? `Coming, ${partySize} of them.` : "Not coming."}${note ? ` ${note}` : ""}`);
  redirect(`/p/${token}?g=${g}&done=${coming ? "yes" : "no"}`);
}

async function join(token: string, formData: FormData) {
  "use server";
  const store = await getStore();
  const event = await store.findOne("events", { publicToken: token });
  if (!event) notFound();
  if (!event.isLive) redirect(`/p/${token}`);
  const g = String(formData.get("g") ?? "");
  const guest = g ? await store.findOne("guests", { token: g }) : null;
  if (!guest || guest.eventId !== event.id) redirect(`/p/${token}?done=unknown`);
  const item = await store.findOne("running_order", { id: String(formData.get("activity") ?? "") });
  // A line from another event, or one the whole group does, is not something to be added to: the
  // first would leak between events and the second is not a choice anybody makes.
  if (!item || item.eventId !== event.id || !item.signup) redirect(`/p/${token}?g=${g}`);
  const ids = new Set(item.goingIds ?? []);
  const wantsIn = String(formData.get("in") ?? "") === "1";
  if (wantsIn) ids.add(guest.id);
  else ids.delete(guest.id);
  try {
    await store.update("running_order", item.id, { goingIds: [...ids] });
  } catch {
    // A choice that cannot be saved says so, rather than throwing a 500 at a guest.
    redirect(`/p/${token}?g=${g}&joined=error`);
  }
  redirect(`/p/${token}?g=${g}&joined=${wantsIn ? "yes" : "no"}`);
}

export default async function PublicEvent({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ g?: string; done?: string; joined?: string }> }) {
  const { token } = await params;
  const { g, done, joined } = await searchParams;
  const store = await getStore();
  const event = await store.findOne("events", { publicToken: token });
  if (!event) notFound();
  if (!event.isLive) {
    return (
      <main className="min-h-screen px-6 md:px-20 py-24 max-w-2xl mx-auto flex flex-col gap-6">
        <span className="eyebrow text-accent">Not just yet</span>
        <h1 className="display text-5xl md:text-7xl">{event.name}</h1>
        <p className="text-xl text-ink-soft">The organiser is still getting this ready. Check back soon, or ask them for the link once it is live.</p>
        <span className="text-sm text-muted">Jollimo</span>
      </main>
    );
  }
  // A guest token belongs to one event. Without the second half of this, a token from another
  // event rendered that person's name, party size and note on this page: a leak between events.
  // The reply action has always checked it; only the read path did not.
  const byToken = g ? await store.findOne("guests", { token: g }) : null;
  const guest = byToken && byToken.eventId === event.id ? byToken : null;
  const guests = await store.list("guests", { eventId: event.id });
  const coming = guests.filter((x) => x.coming).reduce((a, x) => a + x.partySize, 0);
  // Fundraising progress — only shown when the organiser set a target. The target is in the event's
  // own currency, so only money in that currency counts towards it: a Singapore-dollar ticket sale is
  // real money and does not reduce a yuan goal, because nothing here converts one into the other.
  const money = event.target ? await store.list("money_lines", { eventId: event.id }) : [];
  const t = planTotals(money, event.currency);
  const raised = Math.max(0, t.received + t.owedToUs - t.spent - t.promisedOut);
  // What is actually for sale, so the link is only there when there is something behind it.
  const tiers = await store.list("ticket_tiers", { eventId: event.id });
  // Running order — only the parts of the day the committee said guests see. That is a property of the
  // section rather than of its name, which is what makes it work when they rename their parts and cut
  // the day into more or fewer of them.
  const sections = sectionsFor(event);
  const ro = (await store.list("running_order", { eventId: event.id }))
    .filter((r) => sectionIsPublic(sections, r.phase))
    .sort((a, b) => a.time.localeCompare(b.time));
  // A guest at a three-night show wants the night they are coming to, not all three at once, so an
  // event that runs over more than one day gets its lines grouped by the day they are on.
  const roDays = daySpan(event.date, event.endDate);
  const roByDay = Array.from({ length: roDays }, (_, i) => ({ day: i + 1, items: ro.filter((r) => dayOf(r, roDays) === i + 1) })).filter((d) => d.items.length > 0);
  // Contact — the comms seat is the public face of the event
  const seats = await store.list("seats", { eventId: event.id });
  const people = await store.list("people", { eventId: event.id });
  const commsSeat = seats.find((s) => s.key === "comms" && s.mode !== "off");
  const commsPeople: { name: string; email: string }[] = [];
  if (commsSeat) {
    for (const pid of commsSeat.personIds) {
      const p = people.find((x) => x.id === pid);
      if (p) commsPeople.push({ name: p.name, email: p.email });
    }
  }
  const action = rsvp.bind(null, token);
  const joinIt = join.bind(null, token);
  // The optional activities: what a traveller chooses between. Optional is a property of the activity
  // rather than of the part of the day it is in, so this deliberately ignores the public/private split
  // above - a traveller who cannot see the setting-up can still be asked whether they are coming on
  // the long walk. Their breakaway budgets are money lines tied to the activity by id.
  const signupItems = (await store.list("running_order", { eventId: event.id }))
    .filter((r) => r.signup)
    .sort((a, b) => dayOf(a, roDays) - dayOf(b, roDays) || a.time.localeCompare(b.time));
  const budgets = (await store.list("money_lines", { eventId: event.id })).filter((l) => l.activityId);
  const day = eventEntry(event);

  return (
    <main className="min-h-screen mx-auto max-w-6xl w-full">
      <div className="h-48 md:h-72 relative md:rounded-b-3xl overflow-hidden" style={{ background: headerStyle(event).background }}>
        <span className="absolute left-6 md:left-20 bottom-5 text-6xl md:text-8xl drop-shadow">{iconFor(event)}</span>
      </div>

      <section className="px-6 md:px-20 pt-10 pb-12 flex flex-col gap-6 max-w-5xl">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 eyebrow">
          <span className="text-accent">{longDate(event.date)}</span>
          {event.startTime ? <><span className="w-10 h-px bg-ink" /><span className="text-accent">from {clockTime(event.startTime)}</span></> : null}
          <span className="w-10 h-px bg-ink" />
          <span>{event.place || EVENT_TYPES[event.type].name}</span>
        </div>
        <h1 className="display text-6xl md:text-8xl">{event.name}</h1>
        {event.purpose ? <p className="text-xl md:text-2xl leading-relaxed text-ink-soft max-w-2xl">{event.purpose}</p> : null}
        <p className="text-lg text-ink-soft max-w-2xl">{EVENT_TYPES[event.type].name}.{coming > 0 ? ` ${coming} people are coming so far.` : ""}</p>
        {event.target ? (
          <div className="flex flex-col gap-2 max-w-md">
            <div className="flex justify-between text-sm"><span className="font-semibold">{fmt(raised, event.currency)} raised</span><span className="text-muted">of {fmt(event.target, event.currency)}</span></div>
            <div className="h-2 bg-shade"><div className="h-2 bg-accent" style={{ width: `${Math.min(100, Math.round((raised / event.target) * 100))}%` }} /></div>
          </div>
        ) : null}
        {/* No shop, no link. Tickets turned off is a decision the committee made; a tier priced in a
            currency this platform cannot take cannot be bought either, and a link to a shop that can
            only refuse is worse than no link. */}
        {!event.ticketingOff && tiers.some((tier) => ticketsSellableIn(tierCurrency(tier, event.currency)).ok) ? (
          <a href={`/p/${token}/tickets`} className="btn btn-accent">Get tickets</a>
        ) : null}
      </section>

      <section className="px-6 md:px-20 pb-16 grid md:grid-cols-12 gap-10">
        <div className="md:col-span-7 flex flex-col gap-8">
          {roByDay.length > 0 ? (
            <div className="flex flex-col gap-3">
              <h2 className="display-md text-3xl">{orderTitle(event, roDays > 1 ? "What happens, day by day" : "The day")}</h2>
              <div className="rule-top">
                {roByDay.map((d) => (
                  <div key={d.day} className="flex flex-col">
                    {roDays > 1 ? (
                      <span className="eyebrow pt-4">Day {d.day} &middot; {shortDate(dayDate(event, d.day))}</span>
                    ) : null}
                    {d.items.map((r) => (
                      <div key={r.id} className="grid grid-cols-[80px_1fr] gap-4 py-3 border-b border-rule">
                        <span className="font-semibold text-accent num">{r.time}</span>
                        <span>{r.what}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="flex flex-col gap-3">
            <h2 className="display-md text-3xl">Good to know</h2>
            <div className="grid sm:grid-cols-2 gap-6 text-ink-soft leading-relaxed">
              <div><span className="font-semibold text-ink block">Where</span>{event.place || "Details to follow"}</div>
              <div>
                <span className="font-semibold text-ink block">When</span>
                {dateRange(event.date, event.endDate)}{event.startTime ? `, from ${clockTime(event.startTime)}` : ""}
                <span className="flex flex-wrap gap-2 mt-2">
                  <a className="btn btn-sm" href={googleUrl(day)} target="_blank" rel="noreferrer">Add to Google</a>
                  <a className="btn btn-sm" href={outlookUrl(day)} target="_blank" rel="noreferrer">Outlook</a>
                  <a className="btn btn-sm" href={`/p/${token}/calendar`}>Apple or other</a>
                </span>
              </div>
              <div><span className="font-semibold text-ink block">Questions</span>Reply to your invitation email and it reaches the organiser.{commsPeople.length > 0 ? ` Or contact ${commsPeople.map((p) => p.name + (p.email ? ` (${p.email})` : "")).join(", ")}.` : ""}</div>
            </div>
          </div>
        </div>

        <div className="md:col-span-5">
          {guest ? (
            <div className="card flex flex-col gap-4">
              <span className="eyebrow">Hello {guest.name.split(" ")[0]}</span>
              {event.rsvpBy ? (
                <p className="text-sm text-muted">
                  Please answer by <span className="font-semibold text-ink">{longDate(event.rsvpBy)}</span>. After that the numbers go to the kitchen.
                </p>
              ) : null}
              {done === "yes" ? (
                <p className="text-lg">Lovely. You are down as coming{guest.partySize > 1 ? `, ${guest.partySize} of you` : ""}. See you on the day.</p>
              ) : done === "no" ? (
                <p className="text-lg">Thanks for letting us know. You will be missed.</p>
              ) : guest.repliedAt ? (
                <p className="text-lg">You said {guest.coming ? "yes" : "no"}. Change your mind below.</p>
              ) : (
                <p className="text-lg">Are you coming?</p>
              )}
              <form action={action} className="flex flex-col gap-3">
                <input type="hidden" name="g" value={guest.token} />
                <label className="label" htmlFor="partySize">How many of you, counting yourself</label>
                <input id="partySize" name="partySize" type="number" min={1} className="field" defaultValue={guest.partySize} />
                <label className="label" htmlFor="note">Anything we should know. Food you can&apos;t eat, a lift you need</label>
                <input id="note" name="note" className="field" defaultValue={guest.note} />
                <div className="flex gap-2">
                  <button className="btn btn-accent flex-1" type="submit" name="answer" value="yes">Yes, I&apos;m coming</button>
                  <button className="btn flex-1" type="submit" name="answer" value="no">Sorry, no</button>
                </div>
              </form>
              {/* The set. Some of a weekend away is the whole group and some of it is a choice, so
                  the optional ones are here for the person to tick, from their own link, with no
                  account - the same way they answer for the door. */}
              {signupItems.length > 0 ? (
                <div className="flex flex-col gap-3 pt-3 border-t border-rule">
                  <span className="eyebrow">Pick what you are in for</span>
                  {joined === "yes" ? <p className="text-sm text-muted">In. The organiser can see the numbers.</p> : null}
                  {joined === "no" ? <p className="text-sm text-muted">Out. Nothing to explain, and you can change your mind.</p> : null}
                  {joined === "error" ? <p className="text-sm text-late">That did not save. Try again, or tell the organiser.</p> : null}
                  {signupItems.map((a) => {
                    const inIt = (a.goingIds ?? []).includes(guest.id);
                    const cost = budgets.find((l) => l.activityId === a.id)?.budget ?? null;
                    const { people } = activityGoing(a, guests);
                    return (
                      <form key={a.id} action={joinIt} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <input type="hidden" name="g" value={guest.token} />
                        <input type="hidden" name="activity" value={a.id} />
                        <input type="hidden" name="in" value={inIt ? "0" : "1"} />
                        <span className="flex-1 min-w-[12rem] flex flex-col">
                          <span className="text-sm font-medium">
                            {a.day && a.day > 1 ? `Day ${a.day} · ` : ""}{clockTime(a.time)} · {a.what}
                          </span>
                          <span className="text-xs text-muted">
                            {[a.place, a.note, cost ? `${fmt(cost, event.currency)}${perHead(cost, people + (inIt ? 0 : 1)) ? ` · about ${fmt(perHead(cost, people + (inIt ? 0 : 1))!, event.currency)} each` : ""}` : null].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        {/* A plain apostrophe: this is a JavaScript string, not JSX text, so an
                            &apos; here would be printed as four characters. React escapes it for us. */}
                        <Submit className={`btn btn-sm ${inIt ? "btn-solid" : ""}`} busy="Saving&hellip;">{inIt ? "I'm in ✓" : "Count me in"}</Submit>
                      </form>
                    );
                  })}
                  <span className="text-xs text-muted">{cap(wordsFor(event.type).many)} choose this part; the rest of the plan is everyone&apos;s.</span>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="card flex flex-col gap-3">
              <span className="eyebrow">Coming?</span>
              <p className="text-ink-soft">{done === "unknown" ? "That link did not match anyone on the list. " : ""}Your invitation email has your own link. Use that one to reply, so the organiser knows it is you.</p>
            </div>
          )}
        </div>
      </section>

      <footer className="px-6 md:px-20 py-8 border-t border-rule flex justify-between text-sm text-muted">
        <span>{event.name}</span>
        <span>Made with Jollimo</span>
      </footer>
    </main>
  );
}
