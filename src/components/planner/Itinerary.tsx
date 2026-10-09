import type { ReactNode } from "react";
import { isShared, itemBasis, lodgingBasis } from "@/lib/planner/money";
import { citySpan } from "@/lib/planner/summary";
import type { Trip, TripDay, TripItem } from "@/lib/planner/types";
import { DayControls } from "./DayControls";
import { Badge, PageHero, Note } from "./shell";

// Day by day. Ported from renderItinerary() in the prototype's engine/pages.js.
//
// One change to the prototype's rendering, and it is deliberate: the timeline dot's colour came
// from a hardcoded table of four kinds. It now comes from the pack's own category of the same name,
// so "transport" is the same hue in the timeline as in the donut. A pack that names no such
// category falls back to a neutral dot rather than to a colour that means nothing.
//
// `dayEditor` is the second: this page can edit. It is a FUNCTION the page hands in rather than a
// component imported here, so this file stays presentational and knows nothing about actions — and it
// is called per day, so the form for a day sits inside that day rather than in a panel somewhere else.
// The disclosure is closed, so a printed or shared itinerary is still an itinerary.

export function Itinerary({
  trip,
  dayEditor,
  openDay,
}: {
  trip: Trip;
  dayEditor?: (day: TripDay, index: number) => ReactNode;
  /** The day whose form should be open on arrival — the one somebody just saved. */
  openDay?: number | null;
}) {
  const C = trip.copy;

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
            {trip.totalDays} days from {trip.fmt(trip.startDate, "long")} to {trip.fmt(trip.endDate, "long")}{" "}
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
                      {(day.items || []).map((it, j) => {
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
                                <span className={`pl-tl-cost${cost > 0 ? "" : " is-free"}`}>
                                  {cost > 0 ? trip.money(cost) : "free"}
                                  {cost > 0 && shared ? <span className="pl-tl-shared"> shared</span> : null}
                                </span>
                              </div>
                              {it.detail ? <div className="pl-tl-detail">{it.detail}</div> : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {dayEditor ? (
                    // Open on the day somebody has just saved. A save re-renders this page, and a
                    // `<details>` that closed itself every time would make "add a thing, then fill it
                    // in" two separate jobs — so the server decides, from the day in the address.
                    <details className="pl-change no-print" open={openDay === n}>
                      <summary>Change this day</summary>
                      <div style={{ marginTop: "1rem" }}>{dayEditor(day, i)}</div>
                    </details>
                  ) : null}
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
                  <span style={{ marginLeft: "auto" }}>{(day.items || []).length} stops</span>
                </footer>
              </article>
            </div>
          );
        })}
      </div>
    </>
  );
}
