import Link from "next/link";
import { clockTime, longDate } from "@/lib/dates";
import { fmt } from "@/lib/money";
import type { OnNow, OnNowSlot } from "@/lib/onnow";
import { cap } from "@/lib/words";

// The strip that says what is on right now.
//
// This is the one part of the calendar that is about the present rather than about a date you are
// looking at: the grid above it is whatever day you have browsed to, and this is today. A trip is a
// timetable — days, things at times, some of them the whole group's and some chosen — and until now
// the app could only ever show you the whole of it, laid out flat, so the question you actually ask
// while it is happening had no answer on any page.
//
// Everything it knows comes from onNow(), which is pure and takes its clock as an argument. Nothing
// here decides anything; if this file ever works out which day it is, that is the bug the whole
// arrangement exists to prevent.

function Times({ slot }: { slot: OnNowSlot }) {
  return (
    <span className="num text-sm text-muted whitespace-nowrap">
      {clockTime(slot.time)}
      {slot.until ? ` \u2013 ${clockTime(slot.until)}` : ""}
    </span>
  );
}

/** The quiet words that say who a line belongs to: the whole group, or some of them, or not you. */
function Who({ slot, people }: { slot: OnNowSlot; people: string }) {
  return (
    <>
      {slot.who ? <span className="text-sm text-muted">{slot.who}</span> : null}
      {slot.place ? <span className="text-sm text-muted">{slot.place}</span> : null}
      {slot.optional ? <span className="eyebrow-pill">{slot.going}</span> : null}
      {slot.cost !== null ? <span className="num text-sm text-muted">{fmt(slot.cost, slot.currency)}</span> : null}
      {!slot.guestsSee ? <span className="text-xs text-muted">not on the {people}&apos; page</span> : null}
      {!slot.mine ? <span className="text-xs text-late">you are not in this one</span> : null}
    </>
  );
}

export function OnNowStrip({ on, base, people, orderWord }: { on: OnNow; base: string; people: string; orderWord: string }) {
  const front = on.live ?? on.elsewhere ?? on.next;

  return (
    <section className="card flex flex-col gap-4" aria-label="What is on now">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="eyebrow text-accent">What is on now</span>
        <span className="text-sm text-muted">
          {on.state === "during" ? on.banner : on.state === "before" ? `It starts ${longDate(on.startsOn)}` : on.state === "after" ? `It finished ${longDate(on.endsOn)}` : ""}
        </span>
      </div>

      {on.state === "unknown" ? (
        <p className="text-sm text-muted">This event&apos;s dates cannot be read, so there is nothing to say about today.</p>
      ) : on.state === "before" ? (
        <p className="text-sm text-muted">
          Nothing yet. {on.dayCount > 1 ? `${on.dayCount} days, from ` : ""}
          {longDate(on.startsOn)}. <Link href={`${base}/running-order`}>The {orderWord.toLowerCase()}</Link> is where this fills up.
        </p>
      ) : on.state === "after" ? (
        <p className="text-sm text-muted">That is it. It ran to {longDate(on.endsOn)}.</p>
      ) : on.slots.length === 0 ? (
        <p className="text-sm text-muted">
          Nothing has a time on it today. <Link href={`${base}/running-order`}>Add it to the {orderWord.toLowerCase()}</Link> and it appears here.
        </p>
      ) : (
        <>
          {front ? (
            <div className="rounded-2xl border border-accent/40 bg-shade/50 p-4 flex flex-col gap-2">
              <span className="eyebrow text-accent">
                {on.live ? "On now" : on.elsewhere ? `Where ${cap(people)} are` : "Next up"}
              </span>
              <span className="display-md text-2xl md:text-3xl">{front.what}</span>
              <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <Times slot={front} />
                <Who slot={front} people={people} />
              </span>
              {front.note ? <span className="text-sm text-muted">{front.note}</span> : null}
              {on.elsewhere ? <span className="text-sm text-late">You are not in this one, so it is not on for you.</span> : null}
            </div>
          ) : (
            <p className="text-sm text-muted">Nothing left today.</p>
          )}

          {!on.hasTimes ? (
            <p className="text-sm text-late">
              Some of today&apos;s lines have no time on them, so nothing can be called &ldquo;on now&rdquo;. The order of the day is still right.
            </p>
          ) : null}

          <div className="rule-top">
            {on.slots.map((s) => (
              <div key={s.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5 border-b border-rule">
                <Times slot={s} />
                <span className={s.state === "on" ? "font-semibold" : s.state === "done" ? "text-muted" : ""}>{s.what}</span>
                <Who slot={s} people={people} />
                {s.state === "on" ? <span className="eyebrow-pill">on now</span> : s.state === "next" ? <span className="eyebrow-pill">next</span> : null}
                <span className="eyebrow-pill">{s.sectionName}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
