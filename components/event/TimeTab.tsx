"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Radio } from "lucide-react";
import type { JollimoEvent } from "@/lib/types";
import { shiftDay, shortDayLabel, todayKey } from "@/lib/day";
import { DayTab } from "./DayTab";
import { WeekView } from "./WeekView";
import { LiveMode } from "./LiveMode";

// THE ZOOM: ONE DAY, THREE DAYS, A WEEK.
//
// The same question at three distances — what is happening, and when. A day is for working in, three days is for a
// weekend or a short trip, a week is for the shape of the whole thing. They are one surface with a control rather than
// three features, because the thing being looked at never changes, only how much of it fits.
export function TimeTab({ event }: { event: JollimoEvent }) {
  const timeZone = event.timezone || "Europe/London";
  const [span, setSpan] = useState<1 | 3 | 7>(1);
  const [anchor, setAnchor] = useState(() => {
    const today = todayKey(timeZone);
    const last = event.endDate || event.startDate;
    return today >= event.startDate && today <= last ? today : event.startDate;
  });
  const [live, setLive] = useState(false);

  const step = span === 1 ? 1 : span;
  const rangeLabel =
    span === 1
      ? ""
      : `${shortDayLabel(anchor, timeZone).weekday} ${shortDayLabel(anchor, timeZone).day} — ${shortDayLabel(shiftDay(anchor, span - 1), timeZone).weekday} ${shortDayLabel(shiftDay(anchor, span - 1), timeZone).day}`;

  return (
    <div className="time-surface">
      <div className="time-controls">
        <div className="segmented" role="group" aria-label="How much to show">
          {([1, 3, 7] as const).map((option) => (
            <button
              key={option}
              type="button"
              className={span === option ? "is-active" : ""}
              aria-pressed={span === option}
              onClick={() => setSpan(option)}
            >
              {option === 1 ? "Day" : option === 3 ? "3 days" : "Week"}
            </button>
          ))}
        </div>

        {span > 1 ? (
          <div className="time-range">
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => setAnchor(shiftDay(anchor, -step))} aria-label="Earlier">
              <ChevronLeft className="icon" />
            </button>
            <span>{rangeLabel}</span>
            <button type="button" className="icon-btn icon-btn-sm" onClick={() => setAnchor(shiftDay(anchor, step))} aria-label="Later">
              <ChevronRight className="icon" />
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAnchor(todayKey(timeZone))}>
              Today
            </button>
          </div>
        ) : null}

        <button type="button" className="btn btn-outline btn-sm" onClick={() => setLive(true)} style={{ marginLeft: "auto" }}>
          <Radio className="icon" /> Live
        </button>
      </div>

      {span === 1 ? (
        <DayTab key={anchor} event={event} initialDay={anchor} onDayChange={setAnchor} />
      ) : (
        <WeekView
          event={event}
          startDay={anchor}
          span={span === 3 ? 3 : 7}
          onPickDay={(day) => {
            setAnchor(day);
            setSpan(1);
          }}
        />
      )}

      {live ? <LiveMode event={event} onClose={() => setLive(false)} onGoToDay={(day) => { setAnchor(day); setSpan(1); setLive(false); }} /> : null}
    </div>
  );
}
