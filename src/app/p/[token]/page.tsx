import { notFound, redirect } from "next/navigation";
import { getStore, now } from "@/lib/store";
import { EVENT_TYPES } from "@/lib/knowledge";
import { longDate, clockTime } from "@/lib/dates";
import { logReply } from "@/lib/mail";
import { SEAT_KEYS, type SeatKey } from "@/lib/types";
import { SEATS } from "@/lib/knowledge";
import { fmt, totals } from "@/lib/money";
import { headerStyle, iconFor } from "@/lib/look";

export const dynamic = "force-dynamic";

// The public event page. Anyone with the link sees it. A guest with their own link answers on it.

async function rsvp(token: string, formData: FormData) {
  "use server";
  const store = await getStore();
  const event = await store.findOne("events", { publicToken: token });
  if (!event) notFound();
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

export default async function PublicEvent({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ g?: string; done?: string }> }) {
  const { token } = await params;
  const { g, done } = await searchParams;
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
  const guest = g ? await store.findOne("guests", { token: g }) : null;
  const money = await store.list("money_lines", { eventId: event.id });
  const t = totals(money);
  const raised = Math.max(0, t.received + t.owedToUs - t.spent - t.promisedOut);
  const ro = (await store.list("running_order", { eventId: event.id })).filter((r) => r.phase === "main").sort((a, b) => a.time.localeCompare(b.time));
  const seats = await store.list("seats", { eventId: event.id });
  const people = await store.list("people", { eventId: event.id });
  const chairSeat = seats.find((s) => s.key === "chair");
  const host = chairSeat?.personIds.length ? people.find((p) => p.id === chairSeat.personIds[0])?.name : null;
  const guests = await store.list("guests", { eventId: event.id });
  const coming = guests.filter((x) => x.coming).reduce((a, x) => a + x.partySize, 0);
  const rsvpSeats: SeatKey[] = SEAT_KEYS.filter((k) => seats.find((s) => s.key === k)?.personIds.length);
  const action = rsvp.bind(null, token);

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
        <p className="text-lg text-ink-soft max-w-2xl">{EVENT_TYPES[event.type].name}{host ? `, hosted by ${host}` : ""}.{coming > 0 ? ` ${coming} people are coming so far.` : ""}</p>
        {event.target ? (
          <div className="flex flex-col gap-2 max-w-md">
            <div className="flex justify-between text-sm"><span className="font-semibold">{fmt(raised, event.currency)} raised</span><span className="text-muted">of {fmt(event.target, event.currency)}</span></div>
            <div className="h-2 bg-shade"><div className="h-2 bg-accent" style={{ width: `${Math.min(100, Math.round((raised / event.target) * 100))}%` }} /></div>
          </div>
        ) : null}
        <a href={`/p/${token}/tickets`} className="btn btn-accent">Get tickets</a>
      </section>

      <section className="px-6 md:px-20 pb-16 grid md:grid-cols-12 gap-10">
        <div className="md:col-span-7 flex flex-col gap-8">
          {ro.length > 0 ? (
            <div className="flex flex-col gap-3">
              <h2 className="display-md text-3xl">The day</h2>
              <div className="rule-top">
                {ro.map((r) => (
                  <div key={r.id} className="grid grid-cols-[80px_1fr] gap-4 py-3 border-b border-rule">
                    <span className="font-semibold text-accent num">{r.time}</span>
                    <span>{r.what}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="flex flex-col gap-3">
            <h2 className="display-md text-3xl">Good to know</h2>
            <div className="grid sm:grid-cols-2 gap-6 text-ink-soft leading-relaxed">
              <div><span className="font-semibold text-ink block">Where</span>{event.place || "Details to follow"}</div>
              <div><span className="font-semibold text-ink block">When</span>{longDate(event.date)}{event.startTime ? `, from ${clockTime(event.startTime)}` : ""}</div>
              <div><span className="font-semibold text-ink block">Questions</span>{event.type === "fundraiser" || event.type === "competition" ? "Ask anyone on the committee below." : "Reply to your invitation email and it reaches the organiser."}</div>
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
            </div>
          ) : (
            <div className="card flex flex-col gap-3">
              <span className="eyebrow">Coming?</span>
              {event.type === "fundraiser" || event.type === "competition" ? (
                <p className="text-ink-soft">Just come. Bring the family and tell the neighbours. Share this page with anyone who should know.</p>
              ) : (
                <p className="text-ink-soft">{done === "unknown" ? "That link did not match anyone on the list. " : ""}Your invitation email has your own link. Use that one to reply, so the organiser knows it is you.</p>
              )}
            </div>
          )}
          {rsvpSeats.length > 0 ? (
            <div className="mt-6 text-sm text-muted">
              <span className="eyebrow block mb-2">The committee</span>
              {rsvpSeats.map((k) => {
                const s = seats.find((x) => x.key === k)!;
                return <div key={k}>{SEATS[k].name}. {s.personIds.map((p) => people.find((x) => x.id === p)?.name).filter(Boolean).join(", ")}</div>;
              })}
            </div>
          ) : null}
        </div>
      </section>

      <footer className="px-6 md:px-20 py-8 border-t border-rule flex justify-between text-sm text-muted">
        <span>{event.name}</span>
        <span>Made with Jollimo</span>
      </footer>
    </main>
  );
}
