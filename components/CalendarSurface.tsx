"use client";

import Link from "next/link";
import { eventHref } from "@/lib/urls";
import { tint } from "@/lib/colour";
import { formatMonth, dateInEvent, isSameDay, monthCells, todayISO, toISODate } from "@/lib/dates";
import type { JollimoEvent } from "@/lib/types";

export function CalendarSurface({
  events,
  month,
  selectedId,
  onSelect,
}: {
  events: JollimoEvent[];
  month: Date;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const cells = monthCells(month);
  const rows: Date[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  const today = todayISO();

  return (
    <>
      <div className="cal-dow" aria-hidden="true">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className="cal-grid" role="grid" aria-label={`${formatMonth(month)} calendar`}>
        {rows.map((week, weekIndex) => (
          <div className="cal-week" role="row" key={weekIndex}>
            {week.map((date) => {
              const iso = toISODate(date);
              const dayEvents = events
                .filter((event) => dateInEvent(iso, event))
                .sort((a, b) => {
                  if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
                  return a.title.localeCompare(b.title);
                });
              const outside = date.getMonth() !== month.getMonth();
              const weekend = date.getDay() === 0 || date.getDay() === 6;
              const todayCell = isSameDay(date, new Date());
              const classes = ["cal-day"];
              if (outside) classes.push("is-out");
              if (weekend) classes.push("is-weekend");
              if (todayCell) classes.push("is-today");
              const dateLabel = date.toLocaleDateString("en-GB", {
                weekday: "long", day: "numeric", month: "long", year: "numeric",
              });
              return (
                <div
                  className={classes.join(" ")}
                  role="gridcell"
                  key={iso}
                >
                  <span className="sr-only">{dateLabel}.</span>
                  <span className={`cal-num${iso === today ? " is-today" : ""}`}>{date.getDate()}</span>
                  {dayEvents.slice(0, 3).map((event) => {
                    const range = event.startDate !== event.endDate;
                    const isStart = !range || iso === event.startDate;
                    let stateClass = "cal-chip-single";
                    if (range) {
                      if (iso === event.startDate) stateClass = "start";
                      else if (iso === event.endDate) stateClass = "end";
                      else stateClass = "mid";
                    }
                    const selected = selectedId === event.id ? " is-selected" : "";
                    // A range carries no time suffix: the bar on the following days is what says it continues.
                    const time = !range ? (event.allDay ? "All day" : event.startTime) : "";
                    // A RANGE IS ONE THING, NOT ONE CHIP PER DAY.
                    //
                    // A four-day plan used to repeat a truncated title in every cell it touched — "Lisbon l…,
                    // Lisbon long wee…, Lisbon long wee…" — so the calendar was unreadable at a glance and the plan
                    // never said what it was. The title now appears once, on the day it starts; the days it
                    // continues are a ruled bar, which is how a range reads without being spelled out four times.
                    return (
                      <Link
                        key={`${event.id}-${iso}`}
                        href={eventHref(event)}
                        className={`cal-chip ${stateClass}${selected}${isStart ? "" : " is-bar"}`}
                        style={{
                          background: tint(event.accent, isStart ? 0.14 : 0.1),
                          borderLeftColor: event.accent,
                        }}
                        onMouseEnter={() => onSelect(event.id)}
                        onFocus={() => onSelect(event.id)}
                        title={`${event.title} · ${range ? "date range" : "single date"}`}
                        aria-label={`${event.title}${range && !isStart ? " (continues)" : ""}`}
                      >
                        {isStart ? (
                          <>
                            <span className="chip-dot" style={{ background: event.accent }} aria-hidden="true" />
                            <span className="chip-title">{event.title}</span>
                            {time ? <span className="chip-time">{time}</span> : null}
                          </>
                        ) : (
                          <span className="chip-bar" style={{ background: tint(event.accent, 0.34) }} aria-hidden="true" />
                        )}
                      </Link>
                    );
                  })}
                  {/* "+N more" was a number that did nothing. It now goes to the first plan it is hiding, which is the
                    nearest thing to what somebody meant when they clicked it. */}
                {dayEvents.length > 3 ? (
                  <Link className="cal-more" href={eventHref(dayEvents[3])} onMouseEnter={() => onSelect(dayEvents[3].id)}>
                    +{dayEvents.length - 3} more
                  </Link>
                ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}
