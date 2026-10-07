import Link from "next/link";
import { loadEvent, STAGE_LABEL, personName } from "@/lib/events";
import { statusFor } from "@/lib/status";
import { EVENT_TYPES } from "@/lib/knowledge";
import { seatLabel, seatLabelLower } from "@/lib/seats";
import { fmt, lineCurrency, planTotals } from "@/lib/money";
import { dateRange, dueLabel, shortDate } from "@/lib/dates";
import { PathStrip, Note, SeatTag, Why } from "@/components/ui";
import { headerStyle, iconFor } from "@/lib/look";
import { AutoSaveForm } from "@/components/AutoSaveForm";
import { stepHref } from "@/lib/steps";
import { cap, wordsFor } from "@/lib/words";
import { goLive, toggleStep, chooseThisWeek, resetMyWeek, saveStepText } from "./actions";
import { DraggableBanner } from "@/components/DraggableBanner";
import type { Seat, Step } from "@/lib/types";

// Where the three things this week actually gets chosen. Left alone, Jollimo keeps
// picking by due date, which is a reasonable guess and not the same thing as a
// decision. Two answers per step, and both are remembered: in, or deliberately out.
function ChooseWeek({ id, said, open, seats }: { id: string; said: Map<string, boolean>; open: Step[]; seats: Seat[] }) {
  const decided = [...said.entries()].length;
  return (
    <details className="why">
      <summary>{decided > 0 ? "Change this week's three" : "Choose this week's three"}</summary>
      <div className="why-body flex flex-col gap-4">
        <p className="text-sm text-muted">
          Leave everything alone and I will pick by date as usual. Say yes to something to move it up, or no to keep
          me off it this week. Both stick, so the list stays as you left it.
        </p>
        {decided > 0 ? (
          <form action={resetMyWeek.bind(null, id)} className="self-start">
            <button className="btn btn-sm" type="submit">Let Jollimo pick again</button>
          </form>
        ) : null}
        <div className="rule-top">
          {open.length === 0 ? <p className="py-3 text-muted">Nothing open to choose from.</p> : null}
          {open.map((s) => {
            const v = said.get(s.id);
            return (
              <div key={s.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-2 py-3 border-b border-rule">
                <span className="flex-1 text-sm">{s.title}</span>
                <SeatTag seat={s.seatKey} label={seatLabel(seats, s.seatKey)} />
                <span className="flex gap-2">
                  <form action={chooseThisWeek.bind(null, id, s.id)}>
                    <input type="hidden" name="picked" value="yes" />
                    <button className={`btn btn-sm ${v === true ? "btn-solid" : ""}`} type="submit">This week</button>
                  </form>
                  <form action={chooseThisWeek.bind(null, id, s.id)}>
                    <input type="hidden" name="picked" value="no" />
                    <button className={`btn btn-sm ${v === false ? "btn-solid" : ""}`} type="submit">Not this week</button>
                  </form>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </details>
  );
}

export default async function EventHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await loadEvent(id);
  const base = `/e/${id}`;
  const st = statusFor(b.event, b.steps, b.seats, b.money, b.guests, b.toGo, b.isOwner ? undefined : b.mySeats, b.choices);
  const three = st.three;
  // What this viewer has said about the week: step id to picked or pushed out.
  const said = new Map(b.choices.map((c) => [c.stepId, c.picked]));
  // Offered in the chooser: open steps in the roles that are actually theirs, soonest first.
  const candidates = b.steps
    .filter((s) => !s.done && (b.isOwner || b.mySeats.includes(s.seatKey)))
    .sort((a, z) => a.dueDay - z.dueDay)
    .slice(0, 15);
  // The plan, in the event's own currency. Money in another currency is real but is not part of this
  // arithmetic: see moneyByCurrency in lib/money.ts and the money page.
  const t = planTotals(b.money, b.event.currency);
  const openSeats = b.seats.filter((s) => s.mode !== "off" && s.personIds.length === 0);
  const invited = b.guests.filter((g) => g.invitedAt).length;
  const coming = b.guests.filter((g) => g.coming).reduce((a, g) => a + g.partySize, 0);
  // The people this gathering is for, in the gathering's own word: guests, travellers, delegates.
  const people = wordsFor(b.event.type);
  const nextMeeting = b.meetings.find((m) => m.date >= new Date().toISOString().slice(0, 10));
  const lastMeeting = [...b.meetings].reverse().find((m) => m.minutes);

  const hs = headerStyle(b.event);
  return (
    <div className="flex flex-col gap-12">
      {hs.isPhoto ? (
        <DraggableBanner eventId={id} headerUrl={b.event.header} currentFocus={b.event.headerFocus ?? 50} icon={iconFor(b.event)} />
      ) : (
        <Link href={`${base}/look`} className="block h-28 md:h-44 -mt-2 relative no-underline group rounded-3xl overflow-hidden shadow-card" style={{ background: hs.background }} aria-label="Change the look">
          <span className="absolute left-5 bottom-4 text-5xl md:text-6xl drop-shadow">{iconFor(b.event)}</span>
          <span className="absolute right-4 bottom-3 text-xs font-semibold px-3 py-1.5 rounded-full bg-paper/90 text-ink opacity-0 group-hover:opacity-100 transition">Change the look</span>
        </Link>
      )}
      <div className="grid md:grid-cols-12 gap-6 items-end -mt-6">
        <div className="md:col-span-8 flex flex-col gap-4">
          <div className="eyebrow text-accent">{EVENT_TYPES[b.event.type].name}</div>
          <h1 className="display text-5xl md:text-7xl lg:text-8xl">{b.event.name}</h1>
          <p className="text-lg md:text-xl text-ink-soft">
            {dateRange(b.event.date, b.event.endDate)}. About {b.event.headcount} people.{b.event.place ? ` ${b.event.place}.` : ""}{" "}
            <Link href={`${base}/calendar`} className="text-sm">Calendar</Link>
            {" · "}
            <Link href={`${base}/settings`} className="text-sm">Change</Link>
          </p>
          <p className={`text-xl md:text-2xl leading-snug max-w-2xl ${st.tone === "late" ? "text-late" : st.tone === "fine" ? "text-accent" : "text-ink"}`}>{st.line}</p>
          <div className="flex gap-3 items-center flex-wrap">
            {b.event.isLive ? (
              <span className="eyebrow text-accent">Live</span>
            ) : !b.readOnly && b.accountOwner ? (
              <form action={goLive}>
                <input type="hidden" name="event" value={id} />
                <button className="btn btn-sm btn-accent" type="submit">Go live</button>
              </form>
            ) : null}
            <Link href={`/p/${b.event.publicToken}`} target="_blank" rel="noreferrer" className="text-sm">
              {b.event.isLive ? "See the event page" : `See what ${people.many} see`}
            </Link>
            {!b.event.isLive && !b.readOnly && b.accountOwner ? <Why label="What going live does">It publishes the public page so {people.many} can see it and reply.{b.event.comped ? " The fee is waived for this event, so nothing is charged." : " It charges the fee. Until then, plan for free."}</Why> : null}
          </div>
        </div>
        <div className="md:col-span-4 flex md:flex-col md:items-end items-baseline gap-2">
          <span className="display text-7xl md:text-9xl leading-none">{b.event.closedAt ? "—" : b.dayOf !== null && b.dayCount > 1 ? b.dayOf : Math.abs(b.toGo)}</span>
          <span className="eyebrow">{b.event.closedAt ? "closed" : b.dayOf !== null && b.dayCount > 1 ? `of ${b.dayCount} days` : b.toGo >= 0 ? "days to go" : "days ago"}</span>
        </div>
      </div>

      <PathStrip stage={b.stage} base={base} />

      <div className="grid md:grid-cols-12 gap-10">
        <div className="md:col-span-7 flex flex-col gap-6">
          <h2 className="display-md text-3xl md:text-4xl">
            {three.length === 0 ? "Nothing pressing this week" : three.length === 1 ? "Do this one thing this week" : `Do these ${three.length === 3 ? "three" : "two"} things this week`}
          </h2>
          {three.length === 0 ? (
            <Note>Everything on the path is ticked off, or it is not due yet. Have a look at <Link href={`${base}/steps`}>the full list</Link> if you want to get ahead.</Note>
          ) : (
            <div className="rule-top">
              {three.map((s, i) => {
                const overdue = b.toGo >= 0 && s.dueDay > b.toGo;
                const mine = said.get(s.id) === true;
                return (
                  <div key={s.id} className="grid grid-cols-[48px_1fr] sm:grid-cols-[48px_1fr_auto] gap-x-4 gap-y-3 items-start py-5 border-b border-rule">
                    <span className="display text-4xl text-accent">{i + 1}</span>
                    <div className="flex flex-col gap-1.5">
                      {mine ? <span className="eyebrow text-accent">Yours, not my guess</span> : null}
                      <span className="text-lg font-medium">{s.title}</span>
                      {s.note ? <Why>{s.note}</Why> : null}
                      {s.decision ? <span className="text-sm"><span className="text-muted">Decided.</span> {s.decision}</span> : null}
                      <span className="text-sm text-muted">
                        <SeatTag seat={s.seatKey} label={seatLabel(b.seats, s.seatKey)} /> · {overdue ? <span className="text-late font-medium">Was due {dueLabel(s.dueDay, b.event.date)}</span> : `By ${dueLabel(s.dueDay, b.event.date)}`}
                      </span>
                      {!b.readOnly ? (
                        <details className="why">
                          <summary>Edit the wording</summary>
                          <div className="why-body">
                            <AutoSaveForm action={saveStepText.bind(null, id, s.id)} className="flex flex-col gap-3">
                              <div>
                                <label className="label" htmlFor={`t-${s.id}`}>The step</label>
                                <input id={`t-${s.id}`} name="title" className="field min-h-[44px]" defaultValue={s.title} required />
                              </div>
                              <div>
                                <label className="label" htmlFor={`n-${s.id}`}>Any note</label>
                                <input id={`n-${s.id}`} name="note" className="field min-h-[44px]" defaultValue={s.note} placeholder="Optional" />
                              </div>
                            </AutoSaveForm>
                            <p className="text-sm text-muted mt-3">Saves itself when you leave the box. Changes the wording only, not the date or the role.</p>
                          </div>
                        </details>
                      ) : null}
                    </div>
                    <div className="flex gap-2 col-start-2 sm:col-start-3">
                      {stepHref(b.event, s.link) ? <Link href={`${base}/${stepHref(b.event, s.link)}`} className="btn btn-sm btn-solid">Open</Link> : null}
                      {!b.readOnly ? (
                        <>
                          <form action={toggleStep.bind(null, id, s.id)}>
                            <button className="btn btn-sm" type="submit">Done</button>
                          </form>
                          {!mine ? (
                            <form action={chooseThisWeek.bind(null, id, s.id)}>
                              <input type="hidden" name="picked" value="no" />
                              <button className="btn btn-sm" type="submit" title="Not one of mine this week">Not mine</button>
                            </form>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {!b.readOnly ? <ChooseWeek id={id} said={said} open={candidates} seats={b.seats} /> : null}
          <Link href={`${base}/steps`} className="text-sm font-medium underline underline-offset-4">See everything still to do</Link>

          {openSeats.length > 0 && !b.event.closedAt ? (
            <Note lead={(() => {
              const first = EVENT_TYPES[b.event.type].firstSeats.filter((k) => openSeats.some((s) => s.key === k));
              const names = first.map((k) => seatLabelLower(b.seats, k));
              const firstText = names.length === 0 ? "" : names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
              return (
                <>
                  {first.length === 0 ? "The seats that matter are handed over." : `Hand over ${firstText} first.`} <Link href={`${base}/seats`}>Fill the seats</Link>.
                </>
              );
            })()}>
              {openSeats.length === b.seats.filter((s) => s.mode !== "off").length ? "You are holding every seat yourself, which is normal on day one." : `You are still holding ${openSeats.length} seats yourself.`} The rest can wait.{b.toGo <= 30 ? " It is thirty days out or less, so anything you do not hand over now, you are doing on the day." : ""}
            </Note>
          ) : null}
        </div>

        <div className="md:col-span-5 flex flex-col gap-10">
          <Link href={`${base}/money`} className="card flex flex-col gap-4 no-underline hover:bg-shade">
            <span className="eyebrow">Money so far</span>
            <div className="flex justify-between items-baseline">
              <span className="display-md text-4xl num">{fmt(t.budgetOut, b.event.currency)}</span>
              <span className="text-sm text-muted">planned to spend</span>
            </div>
            <div className="rule-top">
              {[...b.money.filter((l) => l.direction === "out" && !l.isFee)]
                .sort((x, y) => y.budget - x.budget)
                .slice(0, 4)
                .concat(b.money.filter((l) => l.isFee))
                .map((l) => (
                  <div key={l.id} className={`row text-sm ${l.isFee ? "text-muted" : ""}`}>
                    <span>{l.title}</span>
                    <span className="font-medium num">{fmt(l.budget, lineCurrency(l, b.event.currency))}</span>
                  </div>
                ))}
            </div>
            <span className="text-sm text-muted">
              Spent so far {fmt(t.spent, b.event.currency)}.{t.budgetIn > 0 ? ` Coming in ${fmt(t.received, b.event.currency)} of ${fmt(t.budgetIn, b.event.currency)}.` : ""} The report writes itself from this.
            </span>
          </Link>

          <div className="flex flex-col gap-4">
            <span className="eyebrow">Meetings</span>
            <div className="rule-top">
              {nextMeeting ? (
                <Link href={`${base}/meetings`} className="row no-underline">
                  <span>{nextMeeting.title}, {shortDate(nextMeeting.date)}</span>
                  <span className="font-medium">Agenda</span>
                </Link>
              ) : null}
              {lastMeeting ? (
                <Link href={`${base}/meetings`} className="row no-underline text-muted">
                  <span>{lastMeeting.title}, {shortDate(lastMeeting.date)}</span>
                  <span className="font-medium">Minutes</span>
                </Link>
              ) : null}
              {!nextMeeting && !lastMeeting ? (
                <Link href={`${base}/meetings`} className="row no-underline">
                  <span className="text-muted">No meetings yet</span>
                  <span className="font-medium">Set one up</span>
                </Link>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <span className="eyebrow">People</span>
            <div className="rule-top">
              <Link href={`${base}/guests`} className="row no-underline">
                <span>{cap(people.many)}</span>
                <span className="font-medium num">{invited === 0 ? `0 of about ${b.event.headcount} invited` : `${coming} coming, ${invited} invited`}</span>
              </Link>
              <Link href={`${base}/seats`} className="row no-underline">
                <span>Roles</span>
                <span className="font-medium">
                  {b.seats.filter((s) => s.mode !== "off" && s.personIds.length > 0).length === 0
                    ? "All yours for now"
                    : b.seats
                        .filter((s) => s.mode !== "off" && s.personIds.length > 0)
                        .slice(0, 2)
                        .map((s) => `${personName(b.people, s.personIds[0]).split(" ")[0]}, ${seatLabelLower(b.seats, s.key)}`)
                        .join(". ")}
                </span>
              </Link>
              <Link href={`${base}/suppliers`} className="row no-underline">
                <span>Suppliers</span>
                <span className="font-medium">{b.suppliers.length === 0 ? "None yet" : `${b.suppliers.filter((s) => s.repliedAt).length} of ${b.suppliers.length} replied`}</span>
              </Link>
            </div>
          </div>

          <div className="text-sm text-muted">
            You are at <span className="text-ink font-medium">{STAGE_LABEL[b.stage].name}</span> on the path.
          </div>
        </div>
      </div>
    </div>
  );
}
