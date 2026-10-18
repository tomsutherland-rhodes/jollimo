import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { feeStateFor } from "@/lib/fee";
import { MODULES } from "@/lib/modules";
import { Note, Why } from "@/components/ui";
import { startEvent } from "./actions";

// Start an event.
//
// The deck's copy for this page, kept: the eyebrow is "Day 1", the heading is a question, and the
// line under it is the promise — four things, and any of it can change later.
//
// The event-type question is only asked when there is more than one to choose from. With one, a
// dropdown with one option is a control that cannot do anything, so the form says what you will get
// instead. The moment a second type exists, the field appears.
//
// With none, there is no form. An event has to belong to a type, and a row with no type can never be
// opened, so this page says where to add one rather than offering to make something broken.

export const metadata: Metadata = { title: "Start an event" };

const ERRORS: Record<string, string> = {
  name: "Give it a name first — anything you will recognise later.",
  date: "That date did not look like a date. Try again.",
  type: "That is not an event type Jollimo knows.",
};

export default async function StartPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const { err } = await searchParams;

  // WHICH EVENT THIS IS, said before anything is typed. The first one on an account is free and every one
  // after it is paid up front, so the page that makes an event is the page that has to say so — a price
  // discovered later is a price somebody resents. When payments are not configured it says that instead,
  // because an event that is created and not charged is a fact, and a page claiming otherwise is a lie.
  const session = await getSession();
  const fee = session ? await feeStateFor(session.account.id) : null;
  const paymentsReady = Boolean(process.env.STRIPE_SECRET_KEY?.trim());

  if (MODULES.length === 0) {
    return (
      <div className="px-6 md:px-12 py-10 w-full max-w-5xl mx-auto">
        <p className="eyebrow text-accent">Day 1</p>
        <h1 className="display text-5xl md:text-6xl mb-6">Nothing to start yet.</h1>
        <div className="max-w-xl">
          <p className="text-lg text-ink-soft mb-3">No event types exist.</p>
          <p className="text-muted mb-8">
            An event belongs to one, so there is nothing to make until there is one. Adding one to{" "}
            <code>src/lib/modules.ts</code> puts it here.
          </p>
          <Link className="text-sm text-muted hover:text-ink" href="/events">
            Back to your events
          </Link>
        </div>
      </div>
    );
  }

  const only = MODULES.length === 1 ? MODULES[0] : null;

  return (
    <div className="px-6 md:px-12 py-10 w-full max-w-5xl mx-auto">
      <p className="eyebrow text-accent">Day 1</p>
      <h1 className="display text-5xl md:text-6xl mb-6">What is it?</h1>

      <div className="max-w-xl">
        <Note lead="Five things.">One tap to say who it is for, four to fill in. Change any of it later.</Note>

        {fee ? (
          <p className="text-sm text-muted mt-4 mb-0" data-fee={fee.free ? "free" : "paid"}>
            {fee.free ? (
              <>
                <strong>This one is free.</strong> The first event on an account is, and it is the whole
                product — the plan, the money, and the invitations.
              </>
            ) : (
              <>
                Your first event was free. <strong>This one is {fee.fee.label}</strong>, paid before you
                start it.{" "}
                {paymentsReady
                  ? "You will be taken to a card form when you press start."
                  : "Payments are not set up on this deployment, so nothing will be charged — the event is created unbilled."}
              </>
            )}
          </p>
        ) : null}

        <form action={startEvent} className="flex flex-col gap-5 mt-8">
          {/* THE FIRST QUESTION, and the one that changes what the event means rather than what it
              contains: is this for us, or am I arranging it for other people? Two taps, no typing —
              friction here would be paid by everybody, and the answer decides who may press and
              whose money the figures are. */}
          <fieldset>
            <legend className="label mb-2">Who is this for?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="pl-choice">
                <input type="radio" name="audience" value="us" defaultChecked />
                <span>
                  <strong>For us</strong>
                  <span className="text-sm text-muted">
                    Me and the people coming. We plan it together, and everybody says what they are in.
                  </span>
                </span>
              </label>

              <label className="pl-choice">
                <input type="radio" name="audience" value="them" />
                <span>
                  <strong>For other people</strong>
                  <span className="text-sm text-muted">
                    I am arranging it for them — a school trip, a party for somebody else. I can send
                    them a link to answer, but nothing waits on them.
                  </span>
                </span>
              </label>
            </div>
          </fieldset>

          <div>
            <label className="label" htmlFor="name">
              Name
            </label>
            <input
              className="field"
              id="name"
              name="name"
              placeholder="Gran&rsquo;s 80th"
              autoComplete="off"
              required
            />
          </div>

          <div className="flex gap-4 flex-wrap">
            <div className="flex-1 min-w-[12rem]">
              <label className="label" htmlFor="date">
                First day
              </label>
              <input className="field" id="date" name="date" type="date" defaultValue={todayISO()} required />
            </div>
            <div className="flex-1 min-w-[10rem]">
              <label className="label" htmlFor="headcount">
                Roughly how many people
              </label>
              <input className="field" id="headcount" name="headcount" type="number" min="0" max="100000" placeholder="40" />
            </div>
          </div>

          {only ? (
            <p className="text-sm text-muted">
              This will be a <strong>{only.name.toLowerCase()}</strong> event — {only.blurb.toLowerCase()} The
              other types are being written.
              <input type="hidden" name="module" value={only.key} />
            </p>
          ) : (
            <div>
              <label className="label" htmlFor="module">
                What kind of event
              </label>
              <select className="field" id="module" name="module">
                {MODULES.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.name} — {m.blurb}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* HOW PEOPLE GET IN, asked here because both answers are about the shape of the event rather
              than about a setting somebody changes later: a seated event keeps a name and a dietary note
              per ticket, an unseated one needs a count. And the handling fee is a decision somebody has to
              take before the first ticket is sold, not after.

              Both are off by default, and the copy says what off means — an unticked box should never be a
              surprise later. */}
          <fieldset>
            <legend className="label mb-2">How people get in</legend>

            <div className="flex flex-col gap-3">
              <label className="pl-choice" style={{ gap: "0.7rem" }}>
                <input type="checkbox" name="seated" />
                <span>
                  <strong>Seated</strong>
                  <span className="text-sm text-muted">
                    Every ticket is a place, and it carries a name — so the door has a list of people rather
                    than a count. For a dinner, a table, a hall with chairs.
                  </span>
                </span>
              </label>

              <label className="pl-choice" style={{ gap: "0.7rem" }}>
                <input type="checkbox" name="passFeeOn" />
                <span>
                  <strong>Pass the 5% handling fee on to whoever buys a ticket</strong>
                  <span className="text-sm text-muted">
                    Off, and it comes out of what you receive: a R150 ticket is sold for R150 and you keep
                    R142.50 before card fees. On, and the buyer pays R157.50 — you keep the R150 you asked
                    for. Either way the 5% is Jollimo&rsquo;s, and a refunded ticket does not bring it back.
                  </span>
                </span>
              </label>
            </div>
          </fieldset>

          {err ? <p className="text-late">{ERRORS[err] ?? err}</p> : null}

          <div className="flex items-center gap-4">
            <button className="btn btn-accent text-lg px-8 py-4" type="submit">
              Start
            </button>
            <Link className="text-sm text-muted hover:text-ink" href="/events">
              Back to your events
            </Link>
          </div>
        </form>

        <div className="mt-10">
          <Why label="Why five things?">
            One tap to say whether this is for you and the people coming, or something you are
            arranging for other people — that changes who can answer and what the figures mean. Then a
            name, a date and a rough number of people, which is enough to work out the days, what it
            costs, who is doing what and what to bring. Everything else can be filled in any time, and
            nothing here is fixed.
          </Why>
        </div>
      </div>
    </div>
  );
}
