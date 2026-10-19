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
  const fee = session ? await feeStateFor(session.account.id, undefined, session.email) : null;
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

  // Whether any type here can sell tickets at all. If none can, the question is not asked and the ticket
  // switches are not rendered — a form that offers something no type can do is a form that wastes a look.
  const canSell = only ? only.sellable === true : MODULES.some((m) => m.sellable);

  // THE FORM ADAPTS WITH CSS, generated from the registry rather than written three times: which kind is
  // chosen decides whether the ticket question is asked and which scale hint is shown. Written here from
  // MODULES so a fourth type is a module and not a stylesheet edit — the lesson of .cal-span[data-mod].
  const adapts = [
    // The last day is off until a type that spans is chosen; the rules below turn it on.
    ".date-range{display:none}",
    ...MODULES.filter((m) => m.sellable).map(
      (m) => `#start:has(#module option[value="${m.key}"]:checked) .ticket-ask{display:block}`,
    ),
    ...MODULES.filter((m) => m.headcount).map(
      (m) => `#start:has(#module option[value="${m.key}"]:checked) .kind-hint[data-kind="${m.key}"]{display:block}`,
    ),
    // A type that runs for more than a day is asked for its last day. A party and a BBQ are not: their
    // header would claim a span their seed cannot fill. Generated from the registry, so a new type says
    // whether it spans and the form follows.
    ...MODULES.filter((m) => m.spans).map(
      (m) => `#start:has(#module option[value="${m.key}"]:checked) .date-range{display:block}`,
    ),
  ].join("\n");
  return (
    <div className="px-6 md:px-12 py-10 w-full max-w-5xl mx-auto">
      <p className="eyebrow text-accent">Day 1</p>
      <h1 className="display text-5xl md:text-6xl mb-6">What is it?</h1>

      <div className="max-w-xl">
        <Note lead="Five things, and any of it can change later." />

        {fee ? (
          <p className="text-sm text-muted mt-4 mb-0" data-fee={fee.free ? "free" : "paid"}>
            {fee.comped ? (
              <>
                <strong>This event is free.</strong> Your account is comped: every event on it is, and so is
                Jollimo&rsquo;s share of any ticket you sell.
              </>
            ) : fee.free ? (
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

        <form action={startEvent} id="start" className="flex flex-col gap-5 mt-8">
          {/* The rules the form adapts by. Generated from the registry above, and inside the form so the
              `:has()` selectors have the element they look at. */}
          {adapts ? <style>{adapts}</style> : null}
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

            {/* THE LAST DAY, asked here rather than made later. An event used to be a day until somebody
                added the rest one at a time, which is the wrong order: a weekend away is a weekend
                before it is anything else, and the plan should open the right length. Shown only for a
                type that spans — see `spans` in the registry — because a party asked for an end date it
                cannot honour is a header that disagrees with its own plan. */}
            <div
              className="flex-1 min-w-[12rem] date-range"
              style={{ display: only?.spans ? "block" : undefined }}
            >
              <label className="label" htmlFor="endDate">
                Last day
              </label>
              <input className="field" id="endDate" name="endDate" type="date" />
              <p className="text-sm text-muted" style={{ marginTop: "0.35rem" }}>
                Leave it for a single day — a visit starts as a week.
              </p>
            </div>

            <div className="flex-1 min-w-[10rem]">
              <label className="label" htmlFor="headcount">
                Roughly how many people
              </label>
              <input
                className="field"
                id="headcount"
                name="headcount"
                type="number"
                min="0"
                max="100000"
                placeholder={only?.headcount?.placeholder ?? "How many"}
              />
              {/* What "roughly how many" means depends on what is being made: three people for a visit,
                  forty for a party. The type knows its own scale, so it says it — and one line rather
                  than a placeholder that cannot change without a script. */}
              {only?.headcount ? (
                <p className="text-sm text-muted" style={{ marginTop: "0.35rem" }}>
                  {only.headcount.line}
                </p>
              ) : null}
              {only
                ? null
                : MODULES.filter((m) => m.headcount).map((m) => (
                    <p
                      key={m.key}
                      className="text-sm text-muted kind-hint"
                      data-kind={m.key}
                      style={{ marginTop: "0.35rem" }}
                    >
                      {m.headcount?.line}
                    </p>
                  ))}
            </div>
          </div>

          {/* WHAT THE PLAN HOLDS WHEN IT OPENS. Unticked — the default — the event arrives on its own
              dates with the right number of days and nothing invented in them. Ticked, Jollimo fills
              the plan in from the type's own template: days with things on them, a budget, a checklist.

              The default is the blank one on purpose. A template is a good answer to "show me what this
              could be" and a bad answer to "I know what my weekend is", because the first job becomes
              deleting somebody else's plan. The example is still one press away for anybody who wants
              to be shown. */}
          <label className="pl-choice" style={{ gap: "0.7rem" }} htmlFor="example">
            <input type="checkbox" name="example" id="example" />
            <span>
              <strong>Start with an example plan</strong>
              <span className="text-sm text-muted">
                Ticked, the plan arrives filled in from the type&rsquo;s own template — days with
                things on them, a budget, a checklist — and you change whatever is wrong. Left alone,
                it opens on the dates with nothing in it, ready for the first thing you know.
              </span>
            </span>
          </label>

          {/* THE ONE GENTLE QUESTION, and only for a type that can go either way. A party might be a
              kitchen supper or a ticketed night; a visit and a BBQ never sell anything, so for them the
              question is not here at all (see `sellable` in the registry, and sellsTickets() for the rule
              the server applies). */}
          {canSell ? (
            <div className={only ? undefined : "ticket-ask"}>
              <label className="pl-choice" style={{ gap: "0.7rem" }}>
                <input type="checkbox" name="tickets" id="tickets" />
                <span>
                  <strong>Do people pay to come?</strong>
                  <span className="text-sm text-muted">
                    Tick it and this event sells tickets: a price at the door, a list of who has one, and 5%
                    of each ticket to Jollimo. Leave it and the money is a cost you and your people split,
                    which is what most events are.
                  </span>
                </span>
              </label>
            </div>
          ) : null}

          {/* HOW PEOPLE GET IN. Shown only when there are tickets to get in on: for a split there is
              nothing to seat and nothing to pass a handling fee on to. */}
          <fieldset className="ticket-fields">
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
            name, the dates, and a rough number of people: enough to lay the days out, and to fill
            them in from the type&rsquo;s own template if you tick that. Everything else can be filled
            in any time, and nothing here is fixed.
          </Why>
        </div>
      </div>
    </div>
  );
}
