import Link from "next/link";
import { Logo } from "@/components/Logo";
import { getSession } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getStore } from "@/lib/store";
import { EVENT_TYPE_LIST, FEE_FLAT_SGD } from "@/lib/knowledge";
import { dayLabel, daysToGo, longDate } from "@/lib/dates";
import { Why } from "@/components/ui";
import { iconFor } from "@/lib/look";

export const dynamic = "force-dynamic";

const TILE = ["#e3b65a", "#faf7f1", "#b5542a", "#faf7f1", "#1a1a18", "#faf7f1", "#b5542a", "#faf7f1", "#e3b65a", "#faf7f1", "#b5542a", "#faf7f1", "#1a1a18", "#faf7f1", "#e3b65a", "#faf7f1", "#b5542a", "#faf7f1"];

export default async function Home() {
  const session = await getSession();
  const store = await getStore();
  let events = session ? await store.list("events", { accountId: session.account.id }) : [];
  if (session) {
    // Events where this person holds a seat, found by login or by the email the organiser typed.
    const mine = [...(await store.list("people", { role: "seat", userId: session.account.id })), ...(await store.list("people", { role: "seat", email: session.email.toLowerCase() }))];
    const ids = new Set(events.map((e) => e.id));
    for (const p of mine) {
      if (ids.has(p.eventId)) continue;
      const e = await store.get("events", p.eventId);
      if (e) { events.push(e); ids.add(e.id); }
    }
  }
  events = events.sort((a, b) => a.date.localeCompare(b.date));

  return (
    <main className="min-h-screen mx-auto max-w-6xl w-full">
      <header className="flex items-center justify-between px-6 md:px-20 py-6 border-b border-rule">
        <Logo href={null} />
        <nav className="flex gap-6 text-sm font-medium">
          {session && events.length > 0 ? <Link href="/work" className="no-underline">Who is doing what</Link> : null}
          {session && isAdmin(session) ? <Link href="/admin" className="no-underline">All events</Link> : null}
          {session ? <Link href="/start" className="text-accent no-underline">Start an event</Link> : <Link href="/login" className="no-underline">Sign in</Link>}
        </nav>
      </header>

      {events.length > 0 ? (
        <section className="px-6 md:px-20 py-12 flex flex-col gap-6">
          <h1 className="display text-5xl md:text-7xl">Your events</h1>
          <div className="rule-top">
            {events.map((e) => {
              const toGo = daysToGo(e.date);
              return (
                <Link key={e.id} href={`/e/${e.id}`} className="row no-underline hover:bg-shade px-2 -mx-2 py-4">
                  <div className="flex items-center gap-4">
                    <span className="text-3xl">{iconFor(e)}</span>
                    <div className="flex flex-col">
                    <span className="text-xl font-medium">{e.name}</span>
                    <span className="text-sm text-muted">{longDate(e.date)}{e.place ? `, ${e.place}` : ""}</span>
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-accent whitespace-nowrap">{e.closedAt ? "Closed" : dayLabel(toGo)}</span>
                </Link>
              );
            })}
          </div>
          <Link href="/start" className="btn btn-accent self-start">Start another</Link>
        </section>
      ) : (
        <section className="px-6 md:px-20 pt-16 md:pt-24 pb-16 flex flex-col gap-8">
          <div className="grid md:grid-cols-12 gap-10 items-center">
            <div className="md:col-span-7 flex flex-col gap-8">
              <h1 className="display text-6xl md:text-8xl">Running an event?</h1>
              <p className="text-2xl md:text-3xl leading-relaxed text-ink-soft max-w-2xl">Say what it is. Jollimo lays out the rest.</p>
              <div className="flex gap-3 flex-wrap">
                <Link href={session ? "/start" : "/login?next=/start"} className="btn btn-accent text-xl px-8 py-4">Start</Link>
                <Link href="/welcome" className="btn text-xl px-8 py-4">Someone asked me to help</Link>
              </div>
            </div>
            <div className="md:col-span-5 grid grid-cols-3 gap-4 w-full md:ml-auto">
              {EVENT_TYPE_LIST.map((t, i) => (
                <Link key={t.key} href={`/start?type=${t.key}`} title={t.name} className="aspect-square rounded-3xl flex items-center justify-center text-6xl md:text-7xl no-underline transition-transform hover:scale-105 shadow-card" style={{ background: TILE[i % TILE.length] }}>
                  {t.icon}
                </Link>
              ))}
            </div>
          </div>
          <Why label="How it works">
            Tell Jollimo what the event is, when, and roughly how many people. It lays the whole thing out. A path from today to the day, a committee of seats with you in every one until you hand them over, a budget already filled in, a shopping list already worked out, and a list of what goes wrong at this kind of event with a spare and a plan B for each. Every week you get three things to do. Suppliers and guests get their emails from here and reply on a link. On the day, your phone shows the running order. Afterwards, the money report writes itself and Jollimo reads it to you in plain words.
          </Why>
          <Why label="What it costs">
            One fee per event, S$${FEE_FLAT_SGD}. Card on file when you start. Nothing is charged until the event goes live. The fee sits as a line in your own budget.
          </Why>
          <Why label="What Jollimo knows">
            {EVENT_TYPE_LIST.map((t) => t.name).join(". ")}. Each with its own steps, budget, shopping list, running order and list of what goes wrong.
          </Why>
        </section>
      )}

      <footer className="px-6 md:px-20 py-10 border-t border-rule flex justify-between text-sm text-muted">
        <span>Jollimo</span>
        <span>Hosted in Singapore</span>
      </footer>
    </main>
  );
}
