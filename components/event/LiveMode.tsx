"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Clock, X } from "lucide-react";
import { useApp } from "@/lib/store";
import type { JollimoEvent } from "@/lib/types";
import { clockLabel, dayKeyOf, hhmm, minutesOfDay, todayKey, zonedISO } from "@/lib/day";
import { useToast } from "../ToastProvider";

// LIVE MODE: THE SCREEN SOMEBODY HOLDS ON THE DAY.
//
// On the day, nobody wants a plan. They want two answers — what is happening now, and what is next — and one button for
// the only thing that ever goes wrong, which is running late. Pressing it moves everything later by fifteen minutes and
// says what moved, because a running order that disagrees with the room is worse than no running order.
//
// Deliberately full-screen and deliberately sparse: this is glanced at with one hand while holding a tray.
export function LiveMode({
  event,
  onClose,
  onGoToDay,
}: {
  event: JollimoEvent;
  onClose: () => void;
  onGoToDay: (day: string) => void;
}) {
  const { state, updateTask } = useApp();
  const { notify } = useToast();
  const timeZone = event.timezone || "Europe/London";
  const [nowMinutes, setNowMinutes] = useState(() => minutesOfDay(new Date().toISOString(), timeZone));
  const [busy, setBusy] = useState(false);
  // Open on today if the plan covers it, otherwise on the plan's own first day — pressing "Live" on a plan that has
  // already happened should still show its running order rather than an empty screen.
  const [day, setDay] = useState(() => {
    const today = todayKey(timeZone);
    const last = event.endDate || event.startDate;
    return today >= event.startDate && today <= last ? today : event.startDate;
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNowMinutes(minutesOfDay(new Date().toISOString(), timeZone)), 20_000);
    return () => window.clearInterval(timer);
  }, [timeZone]);

  useEffect(() => {
    function onKey(event_: KeyboardEvent) {
      if (event_.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tasks = useMemo(
    () =>
      state.tasks
        .filter((task) => task.eventId === event.id && dayKeyOf(task.startsAt, timeZone) === day)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [state.tasks, event.id, day, timeZone],
  );

  const current = tasks.find((task) => {
    const start = minutesOfDay(task.startsAt, timeZone);
    const end = minutesOfDay(task.endsAt, timeZone) || 24 * 60;
    return nowMinutes >= start && nowMinutes < end;
  });
  const next = tasks.find((task) => minutesOfDay(task.startsAt, timeZone) > nowMinutes);
  const later = tasks.filter((task) => minutesOfDay(task.startsAt, timeZone) > (next ? minutesOfDay(next.startsAt, timeZone) : nowMinutes));

  /** The one button: everything after this point moves later by fifteen minutes. */
  async function runningLate() {
    if (!next) {
      notify("Nothing left today to move.", "error");
      return;
    }
    const cutoff = minutesOfDay(next.startsAt, timeZone);
    const moving = tasks.filter((task) => minutesOfDay(task.startsAt, timeZone) >= cutoff);
    if (!moving.length) return;
    setBusy(true);
    let moved = 0;
    for (const task of moving) {
      const start = minutesOfDay(task.startsAt, timeZone) + 15;
      const end = Math.min(24 * 60, (minutesOfDay(task.endsAt, timeZone) || start) + 15);
      const result = await updateTask(task.id, {
        title: task.title,
        notes: task.notes,
        ownerMemberId: task.ownerMemberId,
        responsibilityId: task.responsibilityId ?? "",
        startsAt: zonedISO(day, hhmm(start), timeZone),
        endsAt: zonedISO(day, hhmm(end), timeZone),
        kind: task.kind,
        status: task.status,
      });
      if (result.ok) moved += 1;
    }
    setBusy(false);
    notify(moved ? `Moved ${moved} ${moved === 1 ? "thing" : "things"} later by 15 minutes.` : "Nothing could be moved.", moved ? "default" : "error");
  }

  return (
    <div className="live" role="dialog" aria-modal="true" aria-label="Live running order">
      <header className="live-head">
        <div>
          <p className="micro">Live</p>
          <h2>{event.title}</h2>
          <p className="live-clock">
            <Clock className="icon" /> {hhmm(nowMinutes)} · {tasks.length} {tasks.length === 1 ? "thing" : "things"} today
          </p>
        </div>
        <div className="live-head-actions">
          {day !== todayKey(timeZone) && todayKey(timeZone) >= event.startDate && todayKey(timeZone) <= (event.endDate || event.startDate) ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDay(todayKey(timeZone))}>Back to today</button>
          ) : null}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close live mode">
            <X className="icon" />
          </button>
        </div>
      </header>

      <section className="live-now">
        {current ? (
          <>
            <p className="micro">Happening now</p>
            <h3>{current.title}</h3>
            <p className="live-when">
              {clockLabel(current.startsAt, timeZone)}–{clockLabel(current.endsAt, timeZone)}
            </p>
          </>
        ) : (
          <>
            <p className="micro">Nothing on right now</p>
            <h3>{next ? next.title : "That is the day."}</h3>
            {next ? <p className="live-when">Next at {clockLabel(next.startsAt, timeZone)}</p> : null}
          </>
        )}
      </section>

      {next ? (
        <section className="live-next">
          <p className="micro">Next</p>
          <h3>{next.title}</h3>
          <p className="live-when">{clockLabel(next.startsAt, timeZone)}–{clockLabel(next.endsAt, timeZone)}</p>
        </section>
      ) : null}

      <div className="live-actions">
        <button type="button" className="btn btn-primary" onClick={() => void runningLate()} disabled={busy || !next}>
          <Check className="icon" /> {busy ? "Moving…" : "Running 15 minutes late"}
        </button>
        <button type="button" className="btn btn-outline" onClick={() => onGoToDay(day)}>
          Open the day properly
        </button>
      </div>

      {later.length ? (
        <section className="live-later">
          <p className="micro">After that</p>
          <ul>
            {later.map((task) => (
              <li key={task.id}>
                <span className="live-later-time">{clockLabel(task.startsAt, timeZone)}</span>
                <span>{task.title}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
