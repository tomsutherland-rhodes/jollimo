import { loadEvent, personName } from "@/lib/events";
import { seatLabel, seatJob } from "@/lib/seats";
import { committeeName } from "@/lib/committee";
import { SEATS, isCoreSeat } from "@/lib/knowledge";
import { type SeatKey } from "@/lib/types";
import { PageTitle, SeatTag } from "@/components/ui";
import { Submit } from "@/components/Submit";
import { fmt, lineCurrency } from "@/lib/money";
import { dueLabel } from "@/lib/dates";
import { dayOf, orderTitle } from "@/lib/order";
import { stepHref } from "@/lib/steps";
import { notFound } from "next/navigation";
import { saveSeatBrief } from "../../actions";

export default async function RoleBrief({ params, searchParams }: { params: Promise<{ id: string; key: string }>; searchParams: Promise<{ edit?: string }> }) {
  const { id, key } = await params;
  const { edit } = await searchParams;
  const b = await loadEvent(id);
  // The seat row is the check, rather than a list of Jollimo's ten: any role on this event has a
  // brief page, including one the committee made up, and a key that is not a role here is a 404.
  const seat = b.seats.find((s) => s.key === key);
  if (!seat) notFound();
  const seatKey = key as SeatKey;

  // Filter everything by this seat
  const mySteps = b.steps.filter((s) => s.seatKey === seatKey).sort((a, z) => a.dueDay - z.dueDay);
  const myMoney = b.money.filter((l) => l.seatKey === seatKey);
  const myShopping = b.shopping.filter((l) => l.seatKey === seatKey);
  const myWrong = b.planB.filter((p) => p.seatKey === seatKey);
  const myRo = b.runningOrder
    .filter((r) => r.who === seatKey)
    .sort((a, z) => dayOf(a, b.dayCount) - dayOf(z, b.dayCount) || a.time.localeCompare(z.time));
  const holders = seat.personIds.map((pid) => ({ id: pid, name: personName(b.people, pid) }));

  return (
    <div className="flex flex-col gap-10 max-w-2xl">
      <PageTitle eyebrow={`${seatLabel(b.seats, seatKey)} for ${b.event.name}`} title="Your role" />

      <div className="card flex flex-col gap-3">
        {/* A role the committee made up has no words of Jollimo's behind it, so an empty brief is
            said out loud rather than left as a blank line they cannot tell from a fault. */}
        {seatJob(b.seats, seatKey, b.event.type) ? (
          <p className="text-lg">{seatJob(b.seats, seatKey, b.event.type)}</p>
        ) : (
          <p className="text-lg text-muted">Nothing written for this role yet. Write the brief below and it is what the person in it reads.</p>
        )}
        {seat.brief ? <p className="text-xs text-muted">Written by {b.event.committeeName ?? committeeName(b.event)}, not by Jollimo.</p> : null}
        {/* A role that stands in for one of the ten is showing that job's words, and saying whose they
            are is the difference between a starting point and a claim about this committee. */}
        {!seat.brief && seat.basedOn && isCoreSeat(seat.basedOn) ? (
          <p className="text-xs text-muted">This role stands in for {SEATS[seat.basedOn].name}, so Jollimo&apos;s words for that job are here. Write your own and they replace them.</p>
        ) : null}
        {holders.length > 0 ? (
          <p className="text-sm text-muted">{holders.map((h) => h.name).join(", ")} {holders.length === 1 ? "is" : "are"} in this seat.</p>
        ) : (
          <p className="text-sm text-muted">This seat is held by you, {b.session.account.name}, for now.</p>
        )}
      </div>

      {/* The brief is guidance for whoever is doing the job, so anybody on the committee can write
          it. Jollimo's own words are the starting point in the box rather than something to retype. */}
      {/* Open when the link from the roles sheet says so, and an id so that link lands on the box
          rather than at the top of the page. */}
      {!b.readOnly ? (
        <details id="brief" open={edit === "1"} className="card flex flex-col gap-3">
          <summary className="cursor-pointer text-sm font-medium">Write your own brief for this role</summary>
          <p className="mt-3 text-sm text-muted">
            Jollimo writes one for each of the ten roles and most events keep it. Write your own and it is what the person in this seat reads: here, on the roles sheet, and in the email they get
            when they join. Clear the box to put Jollimo&apos;s back.
          </p>
          <form action={saveSeatBrief} className="mt-3 flex flex-col gap-3">
            <input type="hidden" name="event" value={id} />
            <input type="hidden" name="key" value={seatKey} />
            <textarea
              name="brief"
              className="field min-h-[9rem]"
              defaultValue={seat.brief ?? seatJob(b.seats, seatKey, b.event.type)}
              maxLength={2000}
              aria-label="What this role is for"
            />
            <Submit className="btn btn-sm btn-solid self-start">Save</Submit>
          </form>
        </details>
      ) : null}

      {mySteps.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="display-md text-3xl">Your steps</h2>
          <div className="rule-top">
            {mySteps.map((s) => (
              <div key={s.id} className={`flex flex-wrap items-baseline gap-x-3 gap-y-2 py-3 border-b border-rule ${s.done ? "opacity-50" : ""}`}>
                <span className={`flex-1 ${s.done ? "line-through" : ""}`}>{s.title}</span>
                <SeatTag seat={s.seatKey} label={seatLabel(b.seats, s.seatKey)} />
                <span className="text-sm text-muted">{s.done ? "Done" : `By ${dueLabel(s.dueDay, b.event.date)}`}</span>
                {stepHref(b.event, s.link) ? <a href={`/e/${id}/${stepHref(b.event, s.link)}`} className="btn btn-sm">Open</a> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {myMoney.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="display-md text-3xl">Your budget</h2>
          <div className="rule-top">
            {myMoney.map((l) => (
              <div key={l.id} className="row text-sm">
                <span>{l.title}</span>
                <span className="num">{fmt(l.budget, lineCurrency(l, b.event.currency))}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {myShopping.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="display-md text-3xl">Your shopping</h2>
          <div className="rule-top">
            {myShopping.map((l) => (
              <div key={l.id} className="row text-sm">
                <span>{l.item}</span>
                <span className="num">{l.quantity} {l.unit}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {myWrong.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="display-md text-3xl">What could go wrong</h2>
          <div className="rule-top">
            {myWrong.map((p) => (
              <div key={p.id} className="flex flex-col gap-1 py-3 border-b border-rule">
                <span className="font-medium">{p.problem}</span>
                <span className="text-sm"><span className="text-muted">Spare.</span> {p.spare}</span>
                <span className="text-sm"><span className="text-muted">Plan B.</span> {p.planB}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {myRo.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="display-md text-3xl">{orderTitle(b.event, "On the day")}</h2>
          <div className="rule-top">
            {myRo.map((r) => (
              <div key={r.id} className="grid grid-cols-[70px_1fr] gap-3 py-3 border-b border-rule items-baseline">
                <span className="flex flex-col">
                  <span className="display-md text-2xl num">{r.time}</span>
                  {/* A line on the second night of three says so, or the brief reads as one day. */}
                  {b.dayCount > 1 ? <span className="text-xs text-muted">Day {dayOf(r, b.dayCount)}</span> : null}
                </span>
                <span>{r.what}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {mySteps.length === 0 && myMoney.length === 0 && myShopping.length === 0 && myWrong.length === 0 && myRo.length === 0 ? (
        <p className="text-muted">Nothing assigned to this role yet. Steps and budget for this seat will appear here once they are set up.</p>
      ) : null}
    </div>
  );
}