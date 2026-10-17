import Link from "next/link";
import { isUnowned, type CockpitDay } from "@/lib/cockpit";
import { WEEKDAY_HEADINGS, dayOfMonth, longDate, monthGrid, monthLabel, monthOf, weekdayIndex } from "@/lib/dates";
import { moduleFor } from "@/lib/modules";

// A month, drawn as a grid.
//
// Server-rendered and made of links, like everything else here: turning a month is a page load with a
// different ?m, and picking a day is a page load with a ?d. No client state, so the calendar cannot
// disagree with the url somebody pasted to a friend.
//
// What a cell holds, in the order it holds it: the date, then a bar for each event whose dates cover
// that day, then as many of the day's blocks as fit. The two are different facts and the page needs
// both — "I am in Lisbon that week" and "the room is booked for the Tuesday" are not the same
// sentence, and a calendar that showed only the second would not be a planning life.

export function MonthGrid({
  month,
  today,
  selected,
  byDate,
}: {
  month: string;
  today: string;
  selected: string | null;
  byDate: Map<string, CockpitDay>;
}) {
  return (
    <div className="cal-grid" role="grid" aria-label={`Calendar for ${monthLabel(month)}`}>
      {WEEKDAY_HEADINGS.map((heading) => (
        <div key={heading} className="cal-head" role="columnheader">
          {heading}
        </div>
      ))}

      {monthGrid(month).map((date) => {
        const day = byDate.get(date);
        const blocks = day?.blocks ?? [];
        const events = day?.events ?? [];
        const shown = blocks.slice(0, 2);

        const classes = ["cal-cell"];
        if (monthOf(date) !== month) classes.push("is-out");
        if (date === today) classes.push("is-today");
        if (date === selected) classes.push("is-picked");

        return (
          <div key={date} className={classes.join(" ")} role="gridcell">
            <Link className="cal-daynum" href={`/?m=${month}&d=${date}`} aria-label={longDate(date)}>
              {dayOfMonth(date)}
            </Link>

            {events.map((event) => {
              // The name is said once per week rather than once per day: seven repetitions of "Lisbon
              // & Porto" is a column of the same words, and the bar's own colour says the rest.
              const named = event.date === date || weekdayIndex(date) === 0;
              return (
                <Link
                  key={event.id}
                  className="cal-span"
                  data-tone={moduleFor(event.module)?.tone ?? "accent"}
                  href={`/e/${event.id}`}
                  title={`${event.name} — ${longDate(date)}`}
                >
                  {named ? event.name : ""}
                </Link>
              );
            })}

            {shown.map((block) => (
              <Link
                key={`${block.eventId}-${block.id ?? block.date + block.label}`}
                className={`cal-chip${isUnowned(block) ? " is-unowned" : ""}`}
                href={`/e/${block.eventId}/board`}
                title={
                  isUnowned(block)
                    ? `${block.label} — nobody is looking after it yet`
                    : block.label
                }
              >
                {events.length > 1 ? `${block.eventName}: ` : ""}
                {block.time ? `${block.time} ` : ""}
                {block.label}
              </Link>
            ))}

            {blocks.length > shown.length ? (
              <span className="cal-more">+{blocks.length - shown.length} more</span>
            ) : null}
            {blocks.length > 0 ? (
              <span className="cal-count">
                {blocks.length} {blocks.length === 1 ? "thing" : "things"}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
