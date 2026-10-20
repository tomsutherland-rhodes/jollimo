import type { Trip, TripItem } from "@/lib/planner/types";
import { dayItemsInScheduleOrder } from "@/lib/planner/blocks";
import { citySpan, plural } from "@/lib/planner/summary";
import { isShared, itemBasis, lodgingBasis } from "@/lib/planner/money";
import { googleCalendarUrl, wholeEventEntry } from "@/lib/planner/ics";
import { DayControls } from "./DayControls";
import { Badge, PageHero, Note } from "./shell";

// Day by day, for reading and printing.
//
// The itinerary is what the plan becomes: a read-only view with no tab, reachable from the plan and
// readable whenever. It used to carry the day form inside each day — "edit where you read" — and
// that whole idea went with the itinerary becoming an artifact: the days are edited on the Days
// page and arranged on the plan, and this page is what comes out.
//
// One deliberate change from the prototype's rendering remains: the timeline dot's colour comes
// from the pack's own category of the same name, so "transport" is the same hue in the timeline as
// in the donut. A pack that names no such category falls back to a neutral dot.

export function Itinerary({ trip }: { trip: Trip }) {
  const C = trip.copy;

  // The one entry Google's template endpoint can take: the event itself, with the plan in the text.
  const whole = wholeEventEntry(trip);
  const google = whole ? googleCalendarUrl(whole) : null;

  const dotColour = (it: TripItem) =>
    trip.catById[it.cat ?? it.kind ?? ""]?.color ?? "var(--color-rule-strong)";

  let lastCity: string | null = null;

  return (
    <>
      <PageHero
        eyebrow={C.itinerary.title || "Day by day"}
        title={trip.name}
        lede={
          <>
            {plural(trip.totalDays, "day")} from {trip.fmt(trip.startDate, "long")} to {trip.fmt(trip.endDate, "long")}{" "}
            {trip.year}. <span dangerouslySetInnerHTML={{ __html: trip.t(C.itinerary.lede) }} />
          </>
        }
      />

      <div className="pl-wrap" style={{ paddingTop: "1.8rem" }}>
        <DayControls perPersonLabel="All costs per person" />

        {C.itinerary.note ? (
          <div style={{ marginBottom: "1.6rem" }}>
            <Note tone="warn">
              <span dangerouslySetInnerHTML={{ __html: trip.t(C.itinerary.note) }} />
            </Note>
          </div>
        ) : null}

        {trip.days.map((day, i) => {
          const n = i + 1;
          const date = trip.dateForDay(n);
          const newCity = day.city !== lastCity;
          lastCity = day.city;

          return (
            <div key={n}>
              {newCity ? (
                <div className="pl-city-band">
                  <h2>{day.city}</h2>
                  <Badge>{citySpan(trip, day.city)}</Badge>
                </div>
              ) : null}

              <article className="pl-day" data-day={n} id={`day-${n}`}>
                <header className="pl-day-head">
                  <div className="pl-day-num">
                    <small>DAY</small>
                    {n}
                  </div>
                  <div className="pl-day-head-main">
                    <h3>{day.title}</h3>
                    <div className="pl-day-date">
                      {trip.fmt(date, "long")} · {day.city}
                    </div>
                  </div>
                  <div className="pl-day-tags">
                    {(day.tags || []).map((t) => (
                      <Badge key={t} tone="accent">
                        {t}
                      </Badge>
                    ))}
                  </div>
                </header>

                <div className="pl-day-body">
                  {day.note ? (
                    <div style={{ margin: "0.9rem 0 0.3rem" }}>
                      <Note>{day.note}</Note>
                    </div>
                  ) : null}

                  {(day.items ?? []).length === 0 ? (
                    <p className="text-muted" style={{ padding: "0.8rem 0" }}>
                      Nothing planned for this day yet.
                    </p>
                  ) : (
                    <ul className="pl-tl">
                      {dayItemsInScheduleOrder(day.items).map((it, j) => {
                        const hasPrice = typeof it.cost === "number" && Number.isFinite(it.cost);
                        const cost = Number(it.cost) || 0;
                        // A shared cost shows the price that was actually paid, marked, rather than
                        // one person's share: the reader is looking at what the thing costs, and the
                        // budget page is where it gets divided.
                        const shared = isShared(itemBasis(it));
                        return (
                          <li key={j}>
                            <div className="pl-tl-time">{it.time || ""}</div>
                            <div className="pl-tl-dot" aria-hidden="true">
                              <i style={{ background: dotColour(it) }} />
                            </div>
                            <div className="pl-tl-main">
                              <div className="pl-tl-label">
                                {it.label}
                                {hasPrice ? (
                                  <span className={`pl-tl-cost${cost === 0 ? " is-free" : ""}`}>
                                    {trip.money(cost)}
                                    {shared ? <span className="pl-tl-shared"> shared</span> : null}
                                  </span>
                                ) : null}
                              </div>
                              {it.detail ? <div className="pl-tl-detail">{it.detail}</div> : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <footer className="pl-day-foot">
                  <span>
                    Day total: <b>{trip.money(trip.dayTotal(day))}</b> per person
                  </span>
                  {day.lodging ? (
                    <span>
                      Sleep: <b>{day.lodging.place}</b>
                      {day.lodging.cost
                        ? isShared(lodgingBasis(day.lodging))
                          ? ` · ${trip.money(day.lodging.cost)} a night${
                              trip.people > 1 ? `, split ${trip.people} ways` : ""
                            }`
                          : ` · ${trip.money(day.lodging.cost)} each a night`
                        : ""}
                    </span>
                  ) : null}
                  <span style={{ marginLeft: "auto" }}>{plural((day.items || []).length, "stop")}</span>
                </footer>
              </article>
            </div>
          );
        })}

        {/* TAKE IT WITH YOU. Two ways in, because the two worlds open different things: Google Calendar
            takes a composed link — one event, the whole plan in its description — and every other
            calendar (Apple's, Outlook's, Google's own importer) takes the .ics, which carries the dates
            AND an entry per timed thing. Neither carries money or anybody's name: a calendar is the most
            shareable thing this page produces. */}
        <section className="card no-print" id="calendar" style={{ marginTop: "2rem" }}>
          <h2 className="display-md text-2xl mb-2">Take it with you</h2>
          <p className="text-ink-soft mb-4" style={{ maxWidth: "44rem" }}>
            The dates, and everything on the plan that has a time. Google Calendar takes the whole event as
            one entry, with the plan in its description; the file gives every timed thing its own entry, so
            a day reads in your calendar the way it reads here. No costs, and nobody&rsquo;s name.
          </p>
          <div className="flex gap-3 flex-wrap items-center">
            {google ? (
              <a className="btn btn-accent" href={google} target="_blank" rel="noreferrer">
                Google Calendar
              </a>
            ) : null}
            <a className="btn" href={`/e/${trip.slug}/calendar`}>
              Apple Calendar, or any calendar (.ics)
            </a>
          </div>
        </section>
      </div>
    </>
  );
}


