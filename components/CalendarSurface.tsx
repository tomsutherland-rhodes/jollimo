"use client";

import Link from "next/link";
import { eventHref } from "@/lib/urls";
import { formatMonth, dateInEvent, isSameDay, monthCells, todayISO, toISODate } from "@/lib/dates";
import type { JollimoEvent } from "@/lib/types";

function toneClass(accent: string): string {
  if (accent === "#C08A3E") return "gold";
  if (accent === "#A94F33") return "terra";
  if (accent === "#7D8F5B") return "sage";
  return "";
}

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
                    let stateClass = "cal-chip-single";
                    if (event.startDate !== event.endDate) {
                      if (iso === event.startDate) stateClass = "start";
                      else if (iso === event.endDate) stateClass = "end";
                      else stateClass = "mid";
                    }
                    const selected = selectedId === event.id ? " is-selected" : "";
                    const time = event.startDate === event.endDate
                      ? (event.allDay ? "All day" : event.startTime)
                      : iso === event.startDate ? "Starts" : iso === event.endDate ? "Ends" : "";
                    return (
                      // A chip opens its plan: that is what a calendar chip means everywhere, and the peek
                      // already shows the first event on its own, so a click that only re-selects looks like a
                      // dead control. Hover and focus still drive the peek, which is where a peek belongs.
                      <Link
                        key={event.id}
                        href={eventHref(event)}
                        className={`cal-chip ${stateClass} ${toneClass(event.accent)}${selected}`}
                        onMouseEnter={() => onSelect(event.id)}
                        onFocus={() => onSelect(event.id)}
                        title={`${event.title} · ${event.startDate === event.endDate ? "single date" : "date range"}`}
                      >
                        <span className="chip-title">{event.title}</span>
                        {time ? <span className="chip-time">{time}</span> : null}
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
