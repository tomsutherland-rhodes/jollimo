import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { buildTrip } from "@/lib/planner/trip";
import type { TripPack } from "@/lib/planner/types";
import lisbonPorto from "@trips/lisbon-porto/trip";

// The front door.
//
// Until this page existed, a stranger who typed jollimo.com was sent to a box asking for their
// email address. The 17 October audit put it plainly: "his first screen is a sign-in form, and the
// pitch is one tap behind it." This page is the pitch, and the front page is still the calendar for
// anybody who is signed in — the rewrite that chooses between them is in src/middleware.ts.
//
// IT SHOWS A REAL PLAN, not a picture of one. The card in the hero is built at render time from the
// same reference pack /sample reads, through the same buildTrip(), so its days, times and figures are
// the engine's. That matters more than it sounds: a screenshot can claim a total it never computed,
// and this cannot, because there is no second implementation of the money to be wrong with.
//
// Nothing here is a client component. A landing page that needs JavaScript to show its first line is
// a landing page for people who already trust you.

export const metadata: Metadata = {
  title: "Jollimo — the days, the people, and the money",
  description:
    "A planning engine for a trip, a party or a fundraiser: the days and everything on them, who is in on it, who is looking after it, and what it costs each. No accounts for the people you are arranging for.",
};

/** The day shown in the hero. Day 3 of Lisbon & Porto — a day trip with times, prices and a note. */
const SPECIMEN_DAY = 3;

export default function Welcome() {
  const trip = buildTrip(lisbonPorto as unknown as TripPack);
  const day = trip.days[SPECIMEN_DAY - 1];
  const rows = (day?.items ?? []).filter((item) => item.label).slice(0, 5);
  const dayDate = trip.fmt(trip.dateForDay(SPECIMEN_DAY), "medium");

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-rule">
        <div className="px-6 md:px-12 py-4 flex items-center gap-6 max-w-[1120px] mx-auto w-full">
          <Logo href="/" />
          <nav className="ml-auto flex items-center gap-4 md:gap-7 text-sm">
            <Link className="hidden md:inline text-muted hover:text-ink no-underline" href="#what">
              What it does
            </Link>
            <Link className="hidden sm:inline text-muted hover:text-ink no-underline" href="/sample">
              A real plan
            </Link>
            <Link className="text-muted hover:text-ink no-underline" href="/login">
              Sign in
            </Link>
            <Link className="btn btn-accent btn-sm whitespace-nowrap" href="/start">
              Start an event
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* ── The pitch, and the proof beside it ─────────────────────────── */}
        <section className="px-6 md:px-12 pt-14 md:pt-24 pb-16 md:pb-24 max-w-[1120px] mx-auto w-full">
          <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-16 items-center">
            <div>
              <p className="eyebrow text-accent">A planning engine</p>
              <h1 className="display text-[clamp(2.6rem,5.4vw,4.7rem)] mt-5 mb-7">
                The days,
                <br />
                the people,
                <br />
                and the money.
              </h1>
              <p className="text-lg md:text-xl text-ink-soft leading-relaxed max-w-[36rem]">
                Jollimo arranges a trip, a party or a whole fundraiser in one place: what happens on
                each day, who is in on it, who is looking after it, and what it costs each. The people
                you are arranging for need no account — they get a link and answer in a tap.
              </p>

              <div className="flex flex-wrap gap-3 mt-9">
                <Link className="btn btn-accent text-base px-6" href="/start">
                  Start an event
                </Link>
                <Link className="btn text-base px-6" href="/sample">
                  Look at a real plan
                </Link>
              </div>

              <p className="text-sm text-muted mt-6">
                The first event is free · Nothing to install · Built for the phone in your hand
              </p>
            </div>

            {/* A real day of a real plan. Read from the pack, never typed in by hand. */}
            <div className="card" style={{ boxShadow: "var(--shadow-lift)" }}>
              <div className="flex items-baseline justify-between gap-3 mb-1">
                <p className="eyebrow text-muted" style={{ fontSize: "0.68rem" }}>
                  {trip.name} · Day {SPECIMEN_DAY} of {trip.totalDays}
                </p>
                <p className="text-xs text-muted whitespace-nowrap">{dayDate}</p>
              </div>
              <h2 className="display-md text-2xl md:text-3xl mt-1">{day?.title}</h2>
              <p className="text-sm text-muted mt-1">{day?.city}</p>

              <ul className="mt-4" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {rows.map((item, i) => (
                  <li
                    key={`${item.time ?? i}-${item.label}`}
                    className="flex items-baseline gap-3 py-2.5 border-b border-rule last:border-b-0"
                  >
                    <span className="text-xs text-muted num w-11 flex-none">{item.time ?? ""}</span>
                    <span className="text-sm md:text-[0.95rem] leading-snug flex-1">{item.label}</span>
                    <span className="text-sm text-ink-soft num flex-none">
                      {item.cost ? trip.money(item.cost) : ""}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex items-baseline justify-between gap-3 mt-4 pt-4 border-t border-rule">
                <span className="text-sm text-muted">
                  {trip.people} people, all in
                </span>
                <span className="text-sm font-semibold num">{trip.money(trip.perPerson)} each</span>
              </div>
              <p className="text-xs text-muted mt-3 leading-relaxed">
                A real plan, computed by the engine as this page loaded — not a picture of one.{" "}
                <Link className="underline underline-offset-4 hover:text-ink" href="/sample">
                  Read the whole week
                </Link>
                .
              </p>
            </div>
          </div>
        </section>

        {/* ── Three things ───────────────────────────────────────────────── */}
        <section id="what" className="border-t border-rule px-6 md:px-12 py-16 md:py-24">
          <div className="max-w-[1120px] mx-auto w-full">
            <p className="eyebrow text-accent">What it holds</p>
            <h2 className="display text-[clamp(2rem,4vw,3.4rem)] mt-4 max-w-[24ch]">
              Three things. Everything else is made from them.
            </h2>

            <div className="grid md:grid-cols-3 gap-10 md:gap-12 mt-12">
              <div>
                <span className="text-xs font-semibold tracking-widest text-accent num">01</span>
                <h3 className="display-md text-2xl mt-3 mb-3">The days</h3>
                <p className="text-ink-soft leading-relaxed">
                  Each day has its own list: the time, the thing itself, who it is for and who has it.
                  Move something to another day and the plan follows it. Every action has a way back.
                </p>
              </div>
              <div>
                <span className="text-xs font-semibold tracking-widest text-accent num">02</span>
                <h3 className="display-md text-2xl mt-3 mb-3">The people</h3>
                <p className="text-ink-soft leading-relaxed">
                  Who is in on what, who is looking after what, and what each of them has said. A guest
                  list, a committee, one person&apos;s own page — and not an account among them.
                </p>
              </div>
              <div>
                <span className="text-xs font-semibold tracking-widest text-accent num">03</span>
                <h3 className="display-md text-2xl mt-3 mb-3">The money</h3>
                <p className="text-ink-soft leading-relaxed">
                  Costs paid by each of you, or once between you. A named set with a budget of its own.
                  Ten currencies, and every figure per person down to the cent.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Starting ───────────────────────────────────────────────────── */}
        <section className="border-t border-rule px-6 md:px-12 py-16 md:py-24">
          <div className="max-w-[1120px] mx-auto w-full grid lg:grid-cols-[0.9fr_1.1fr] gap-10 lg:gap-16">
            <div>
              <p className="eyebrow text-accent">Starting</p>
              <h2 className="display text-[clamp(2rem,4vw,3.4rem)] mt-4">
                Five questions, and it builds the rest.
              </h2>
            </div>
            <div className="lg:pt-3">
              <p className="text-lg md:text-xl leading-relaxed text-ink-soft">
                What it is called. When it is. Who it is for. Roughly how many people. Which kind of
                thing it is.
              </p>
              <p className="text-ink-soft leading-relaxed mt-5">
                That is the whole of it. Jollimo lays out the days your dates ask for — the right
                number of them, empty and ready, because your weekend is not somebody else&rsquo;s
                example. Would rather be shown one? One tick and the plan arrives filled in from the
                type&rsquo;s own template. Either way every part of it is yours to change.
              </p>
              <p className="text-sm text-muted mt-6">
                A trip, a party, a BBQ and a friend coming to stay are four shapes of the same engine
                rather than four tools.
              </p>
            </div>
          </div>
        </section>

        {/* ── Three kinds ────────────────────────────────────────────────── */}
        <section className="border-t border-rule px-6 md:px-12 py-16 md:py-24">
          <div className="max-w-[1120px] mx-auto w-full">
            <p className="eyebrow text-accent">What you can plan</p>
            <h2 className="display text-[clamp(2rem,4vw,3.4rem)] mt-4 max-w-[26ch]">
              A week away, a party, or somebody coming to stay.
            </h2>

            <div className="grid sm:grid-cols-2 gap-5 mt-12">
              <div className="card">
                <h3 className="display-md text-2xl mb-3">Travel</h3>
                <p className="text-ink-soft leading-relaxed">
                  Ten days, three bases, a flight and a room. The days, the route between them, what to
                  pack, and what it comes to each.
                </p>
                <p className="text-xs text-muted mt-4">Lisbon &amp; Porto, above, is one of these.</p>
              </div>
              <div className="card">
                <h3 className="display-md text-2xl mb-3">Party</h3>
                <p className="text-ink-soft leading-relaxed">
                  One day, forty people, half of whom will never open an app. A guest list, a menu, and
                  who is looking after what.
                </p>
                <p className="text-xs text-muted mt-4">Guests answer from a link, with no account.</p>
              </div>
              <div className="card">
                <h3 className="display-md text-2xl mb-3">BBQ</h3>
                <p className="text-ink-soft leading-relaxed">
                  One afternoon in a garden, and what the meat costs each. Smaller than a party, and the
                  same engine underneath it.
                </p>
                <p className="text-xs text-muted mt-4">A different seed, not a different product.</p>
              </div>
              <div className="card">
                <h3 className="display-md text-2xl mb-3">Hosting</h3>
                <p className="text-ink-soft leading-relaxed">
                  A friend comes to stay for a week. The days, the dinner you cook, what to have in the
                  house — and what to tell them to bring.
                </p>
                <p className="text-xs text-muted mt-4">
                  Which is half the house and half a packing list.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── What it is not ─────────────────────────────────────────────── */}
        <section className="border-t border-rule px-6 md:px-12 py-16 md:py-24">
          <div className="max-w-[1120px] mx-auto w-full">
            <p className="eyebrow text-accent">Honestly</p>
            <h2 className="display text-[clamp(2rem,4vw,3.4rem)] mt-4 mb-12 max-w-[26ch]">
              What it is not.
            </h2>
            <div className="grid md:grid-cols-3 gap-10 md:gap-12">
              <div>
                <h3 className="font-semibold mb-2">Not a chat.</h3>
                <p className="text-ink-soft leading-relaxed">
                  The talking happens where it already happens. Jollimo keeps the plan straight so the
                  talking has something to be about.
                </p>
              </div>
              <div>
                <h3 className="font-semibold mb-2">Not a booking engine.</h3>
                <p className="text-ink-soft leading-relaxed">
                  You book things wherever you book them. This is where the plan and the figures live
                  once you have.
                </p>
              </div>
              <div>
                <h3 className="font-semibold mb-2">Not a dashboard.</h3>
                <p className="text-ink-soft leading-relaxed">
                  There is nothing here to admire from a distance. It is the plan itself, and you work
                  in it.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── The close ──────────────────────────────────────────────────── */}
        <section className="border-t border-rule bg-shade px-6 md:px-12 py-20 md:py-28">
          <div className="max-w-[1120px] mx-auto w-full">
            <h2 className="display text-[clamp(2.3rem,5.5vw,4.4rem)] max-w-[20ch]">
              Start with the first one free.
            </h2>
            <p className="text-lg md:text-xl text-ink-soft leading-relaxed mt-6 max-w-[34rem]">
              Name it, say who it is for, and you will have a plan to look at inside a minute.
            </p>
            <div className="flex flex-wrap gap-3 mt-9 items-center">
              <Link className="btn btn-accent text-base px-6" href="/start">
                Start an event
              </Link>
              <Link className="text-sm text-muted hover:text-ink" href="/login">
                or sign in
              </Link>
            </div>
            <p className="text-sm text-muted mt-6">
              Signing in is a link in your email. There is no password to invent or forget.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule">
        <div className="px-6 md:px-12 py-8 max-w-[1120px] mx-auto w-full flex flex-wrap gap-4 justify-between items-center text-sm text-muted">
          <div className="flex items-center gap-3">
            <Logo size="sm" href="/" />
            <span>A planning engine.</span>
          </div>
          <nav className="flex items-center gap-5">
            <Link className="hover:text-ink no-underline" href="/sample">
              A real plan
            </Link>
            <Link className="hover:text-ink no-underline" href="/start">
              Start an event
            </Link>
            <Link className="hover:text-ink no-underline" href="/login">
              Sign in
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
