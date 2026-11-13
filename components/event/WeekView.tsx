"use client";

import { useMemo } from "react";
import { useApp } from "@/lib/store";
import { tint } from "@/lib/colour";
import type { JollimoEvent } from "@/lib/types";
import {
  DAY_END_HOUR,
  DAY_START_HOUR,
  HOUR_PX,
  clockLabel,
  dayKeyOf,
  minutesOfDay,
  shiftDay,
  shortDayLabel,
  todayKey,
} from "@/lib/day";

// THREE DAYS, OR A WEEK, AT A GLANCE.
//
// The day view answers "what happens when" for one day. Planning anything that spans several — a weekend, an offsite,
// a wedding — needs the shape of the whole stretch first: which day is heavy, which is empty, where the two things
// that matter collide. That is this view.
//
// It is deliberately quiet rather than busy: no drag here. Clicking a column opens that day in the day view, where
// everything can be moved. A week is for seeing; a day is for working.

export function WeekView({
  event,
  startDay,
  span,
  onPickDay,
}: {
  event: JollimoEvent;
  startDay: string;
  span: 3 | 7;
  onPickDay: (day: string) => void;
}) {
  const { state } = useApp();
  const timeZone = event.timezone || "Europe/London";
  const today = todayKey(timeZone);

  const days = useMemo(() => Array.from({ length: span }, (_, index) => shiftDay(startDay, index)), [startDay, span]);
  const tasks = state.tasks.filter((task) => task.eventId === event.id);
  const hours = Array.from({ length: DAY_END_HOUR - DAY_START_HOUR + 1 }, (_, index) => DAY_START_HOUR + index);

  return (
    <div className="week">
      <div className="week-strip">
        {days.map((day) => {
          const label = shortDayLabel(day, timeZone);
          const count = tasks.filter((task) => dayKeyOf(task.startsAt, timeZone) === day).length;
          return (
            <button
              key={day}
              type="button"
              className={`week-day${day === today ? " is-today" : ""}`}
              onClick={() => onPickDay(day)}
            >
              <span className="week-weekday">{label.weekday}</span>
              <span className="week-date">{label.day}</span>
              <span className="week-count">{count ? `${count} ${count === 1 ? "thing" : "things"}` : "—"}</span>
            </button>
          );
        })}
      </div>

      <div className="week-body" style={{ height: (DAY_END_HOUR - DAY_START_HOUR) * HOUR_PX }}>
        <div className="week-hours" aria-hidden="true">
          {hours.map((hour) => (
            <span key={hour} style={{ top: (hour - DAY_START_HOUR) * HOUR_PX }}>
              {String(hour).padStart(2, "0")}:00
            </span>
          ))}
        </div>

        <div className="week-columns">
          {days.map((day) => {
            const dayTasks = tasks.filter((task) => dayKeyOf(task.startsAt, timeZone) === day);
            return (
              <div
                className={`week-column${day === today ? " is-today" : ""}`}
                key={day}
                onClick={() => onPickDay(day)}
                role="button"
                tabIndex={0}
                onKeyDown={(event_) => {
                  if (event_.key === "Enter" || event_.key === " ") {
                    event_.preventDefault();
                    onPickDay(day);
                  }
                }}
                aria-label={`${shortDayLabel(day, timeZone).weekday} ${shortDayLabel(day, timeZone).day}, ${dayTasks.length} things. Open this day.`}
              >
                {hours.map((hour) => (
                  <span className="week-rule" key={hour} style={{ top: (hour - DAY_START_HOUR) * HOUR_PX }} />
                ))}
                {dayTasks.map((task) => {
                  const start = minutesOfDay(task.startsAt, timeZone);
                  const end = minutesOfDay(task.endsAt, timeZone) || 24 * 60;
                  const top = ((Math.max(start, DAY_START_HOUR * 60) - DAY_START_HOUR * 60) / 60) * HOUR_PX;
                  const height = Math.max(((end - Math.max(start, DAY_START_HOUR * 60)) / 60) * HOUR_PX, 18);
                  return (
                    <span
                      key={task.id}
                      className={`week-block${task.status === "done" ? " is-done" : ""}`}
                      style={{ top, height, background: tint(event.accent, 0.16), borderLeftColor: event.accent }}
                      title={`${task.title} · ${clockLabel(task.startsAt, timeZone)}–${clockLabel(task.endsAt, timeZone)}`}
                    >
                      <span className="week-block-time">{clockLabel(task.startsAt, timeZone)}</span>
                      <span className="week-block-title">{task.title}</span>
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
