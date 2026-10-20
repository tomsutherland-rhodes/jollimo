import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { feeStateFor } from "@/lib/fee";
import { MODULES } from "@/lib/modules";
import { Why } from "@/components/ui";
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
  // chosen decides which date range or ticket choices can appear. Written here from MODULES so a fourth
  // type is a module and not a stylesheet edit.
  const adapts = [
    // Choices that are not needed for a useful first draft stay behind the disclosure. Registry-based
    // selectors keep type-specific fields truthful as the catalogue changes.
    ".advanced-field{display:none}",
    "#start:has(details.advanced-options[open]) .advanced-field:not(.ticket-ask){display:block}",
    // The ticket question is its own gate (a type that can sell), so it is excluded from both show rules:
    // "advanced is open" would otherwise offer tickets on a trip that can never sell one.
    // THE ONE THAT IS NOT INSIDE THE FORM. The second-event price is a sibling of <form id="start">, so
    // the rule above could never reach it: it stayed display:none for ever and the price was disclosed
    // nowhere. The page container wraps both, so the disclosure is read from there. (The date-range
    // rules below win over this one, because an id beats an attribute — a party still never offers a
    // last day.)
    "[data-start-page]:has(details.advanced-options[open]) .advanced-field:not(.ticket-ask){display:block}",
    "#start > div > div.advanced-start{display:none}",
    "#start:has(details.advanced-options[open]) > div > div.advanced-start{display:block}",
    ...MODULES.filter((m) => m.spans).map(
      (m) => `#start:has(details.advanced-options[open]):has(#module option[value="${m.key}"]:checked) .date-range{display:block}`,
    ),
    ...MODULES.filter((m) => !m.spans).map(
      (m) => `#start:has(details.advanced-options[open]):has(#module option[value="${m.key}"]:checked) .date-range{display:none}`,
    ),
    ...MODULES.filter((m) => m.sellable).map(
      (m) => `#start:has(#module option[value="${m.key}"]:checked) .ticket-ask{display:block}`,
    ),
    ...MODULES.filter((m) => m.headcount).map(
      (m) => `#start:has(#module option[value="${m.key}"]:checked) .kind-hint[data-kind="${m.key}"]{display:block}`,
    ),
  ].join("\n");
  return (
    <div className="px-6 md:px-12 py-10 w-full max-w-5xl mx-auto" data-start-page>
      <p className="eyebrow text-accent">Start a plan</p>
      <h1 className="display text-5xl md:text-6xl mb-6">What are you planning?</h1>

      <div className="max-w-xl">
        <p className="text-lg text-ink-soft mt-0 mb-2">Start with a name and a date. You can add the details as you go.</p>

        {fee ? (
          <p className="text-sm text-muted mt-4 mb-0 advanced-field" data-fee={fee.free ? "free" : "paid"}>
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
                When does it start?
              </label>
              <input className="field" id="date" name="date" type="date" defaultValue={todayISO()} required />
            </div>

            {/* THE LAST DAY, asked here rather than made later. An event used to be a day until somebody
                added the rest one at a time, which is the wrong order: a weekend away is a weekend
                before it is anything else, and the plan should open the right length. Shown only for a
                type that spans — see `spans` in the registry — because a party asked for an end date it
                cannot honour is a header that disagrees with its own plan. */}
            <div className="flex-1 min-w-[12rem] date-range advanced-field">
              <label className="label" htmlFor="endDate">
                Last day
              </label>
              <input className="field" id="endDate" name="endDate" type="date" />
              <p className="text-sm text-muted" style={{ marginTop: "0.35rem" }}>
                Leave it blank and the type decides: a party is a day, a trip a weekend, a visit a week.
              </p>
            </div>

          </div>

          <details className="advanced-options">
            <summary className="text-sm text-muted" style={{ cursor: "pointer" }}>More options</summary>
            <div className="flex flex-col gap-4 mt-3">
              <div>
              {only ? (
                <p className="text-sm text-muted">
                  Your plan will be a <strong>{only.name.toLowerCase()}</strong>.
                  <input type="hidden" name="module" value={only.key} />
                </p>
              ) : (
                <>
                  <label className="label" htmlFor="module">What kind of plan?</label>
                  <select className="field" id="module" name="module">
                    {MODULES.map((m) => <option key={m.key} value={m.key}>{m.name} — {m.blurb}</option>)}
                  </select>
                </>
              )}
              </div>
              <fieldset>
                <legend className="label mb-2">Who is this for?</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="pl-choice">
                    <input type="radio" name="audience" value="us" defaultChecked />
                    <span><strong>For us</strong><span className="text-sm text-muted">Me and the people coming. We plan it together.</span></span>
                  </label>
                  <label className="pl-choice">
                    <input type="radio" name="audience" value="them" />
                    <span><strong>For other people</strong><span className="text-sm text-muted">I am arranging this for somebody else.</span></span>
                  </label>
                </div>
              </fieldset>

              <div className="advanced-field">
                <label className="label" htmlFor="headcount">About how many people?</label>
                <input className="field" id="headcount" name="headcount" type="number" min="0" max="100000" placeholder={only?.headcount?.placeholder ?? "Optional"} />
                {only?.headcount ? <p className="text-sm text-muted mt-1">{only.headcount.line}</p> : null}
                {only ? null : MODULES.filter((m) => m.headcount).map((m) => (
                  <p key={m.key} className="text-sm text-muted kind-hint" data-kind={m.key} style={{ marginTop: "0.35rem" }}>{m.headcount?.line}</p>
                ))}
              </div>

              <label className="pl-choice" style={{ gap: "0.7rem" }} htmlFor="example">
                <input type="checkbox" name="example" id="example" />
                <span><strong>Show me an example plan</strong><span className="text-sm text-muted">Start with a sample you can change instead of an empty plan.</span></span>
              </label>

              {canSell ? (
                <div className={`advanced-field ${only ? "" : "ticket-ask"}`}>
                  <label className="pl-choice" style={{ gap: "0.7rem" }}>
                    <input type="checkbox" name="tickets" id="tickets" />
                    <span><strong>Do people pay to come?</strong><span className="text-sm text-muted">For ticketed events, Jollimo charges 5% per ticket.</span></span>
                  </label>
                </div>
              ) : null}

              <fieldset className="ticket-fields">
                <legend className="label mb-2">Ticket options</legend>
                <div className="flex flex-col gap-3">
                  <label className="pl-choice" style={{ gap: "0.7rem" }}>
                    <input type="checkbox" name="seated" />
                    <span><strong>Tickets are for named seats</strong><span className="text-sm text-muted">Keep a list of ticket holders rather than just a head count.</span></span>
                  </label>
                  <label className="pl-choice" style={{ gap: "0.7rem" }}>
                    <input type="checkbox" name="passFeeOn" />
                    <span><strong>Add Jollimo&rsquo;s 5% fee to the ticket price</strong><span className="text-sm text-muted">Otherwise it comes out of what you receive.</span></span>
                  </label>
                </div>
              </fieldset>
            </div>
          </details>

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
