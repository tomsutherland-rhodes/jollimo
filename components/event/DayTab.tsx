"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { getCapabilities, getMember, getOwnerMember, whoCan } from "@/lib/permissions";
import { useApp } from "@/lib/store";
import { TASK_LABELS, type JollimoEvent, type Task, type TaskStatus } from "@/lib/types";
import { Avatar } from "../Avatar";
import { useToast } from "../ToastProvider";

// THE DAY, WITH TIME IN IT.
//
// A plan is not only a date. It is a shape of hours, and the question the day before is always the same one:
// what are we doing, at what time, and who is on it. This surface answers it for one day at a time.
//
// Decisions baked in here, from the agreed revision:
//   * a task is time spent, not work owed — it always has a start, an end and an owner
//   * no task is unowned: the composer defaults to the plan owner and lets whoever is creating it choose
//   * overlaps are shown and named rather than hidden; the database stores them happily, because two things
//     at once is a fact about a day, not an error
//   * the day is rendered in the event's timezone, so a plan made in London reads the same in Shanghai
//
// Slice 1 of the revision: form and quick-add, no drag yet. Dragging is slice 2, and it will be a shortcut
// over the same operations this form performs.

// The arithmetic and the quick-add grammar live in lib/day.ts, because the week view needs exactly the same
// answers about the same instants.
import {
  DAY_START_HOUR,
  DAY_END_HOUR,
  HOUR_PX,
  SNAP_MINUTES,
  zoneParts,
  zonedISO,
  dayKeyOf,
  minutesOfDay,
  todayKey,
  shiftDay,
  dayLabel,
  clockLabel,
  hhmm,
  snap,
  parseQuickAdd,
} from "@/lib/day";

// --- the surface ------------------------------------------------------------

export function DayTab({ event, initialDay, onDayChange }: { event: JollimoEvent; initialDay?: string; onDayChange?: (day: string) => void }) {
  const { state, currentProfile, createTask, updateTask, deleteTask } = useApp();
  const { notify } = useToast();
  const caps = getCapabilities(state, event.id, currentProfile.id);
  const canManage = caps.has("manage_responsibilities");
  const ownerMember = getOwnerMember(state, event);
  const myMember = getMember(state, event.id, currentProfile.id);
  const defaultOwner = ownerMember?.id ?? myMember?.id ?? "";

  const timeZone = event.timezone || "Europe/London";
// Open on the day that matters: today if the plan covers today, otherwise the plan's first day. It used to open
  // on today always, so a plan for next Saturday greeted its owner with Friday, an empty timeline and "nothing in
  // it yet" — which reads as a broken page rather than a date choice.
  const [day, setDay] = useState(() => {
    if (initialDay) return initialDay;
    const today = todayKey(timeZone);
    const last = event.endDate || event.startDate;
    return today >= event.startDate && today <= last ? today : event.startDate;
  });
  useEffect(() => {
    onDayChange?.(day);
  }, [day, onDayChange]);
  const [nowMinutes, setNowMinutes] = useState(() => {
    const p = zoneParts(new Date(), timeZone);
    return p.hour * 60 + p.minute;
  });

  // A clock that ticks: the now line moves without anything being fetched.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const p = zoneParts(new Date(), timeZone);
      setNowMinutes(p.hour * 60 + p.minute);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [timeZone]);

  const members = useMemo(
    () => state.members.filter((member) => member.eventId === event.id && member.status === "active"),
    [state.members, event.id],
  );
  const responsibilities = useMemo(
    () => state.responsibilities.filter((item) => item.eventId === event.id && item.status !== "done"),
    [state.responsibilities, event.id],
  );
  const profileOf = (memberId: string) => {
    const member = members.find((item) => item.id === memberId);
    return member ? state.profiles.find((profile) => profile.id === member.profileId) : undefined;
  };

  const tasks = useMemo(
    () =>
      state.tasks
        .filter((task) => task.eventId === event.id && dayKeyOf(task.startsAt, timeZone) === day)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [state.tasks, event.id, day, timeZone],
  );

  // Overlaps, named: pairs whose times intersect. Shown, never hidden.
  const overlaps = useMemo(() => {
    const pairs: [Task, Task][] = [];
    for (let i = 0; i < tasks.length; i++) {
      for (let j = i + 1; j < tasks.length; j++) {
        if (tasks[i].startsAt < tasks[j].endsAt && tasks[j].startsAt < tasks[i].endsAt) {
          pairs.push([tasks[i], tasks[j]]);
        }
      }
    }
    return pairs;
  }, [tasks]);

  // Lane assignment: greedily give each task the first column free at its start. Two tasks that do not
  // overlap share a lane; two that do get their own, and laneCount sets every width so nothing is covered.
  const { laneOf, laneCount } = useMemo(() => {
    // ends[i] is the latest end time currently held by lane i.
    const ends: string[] = [];
    const assign = new Map<string, number>();
    for (const task of tasks) {
      let lane = 0;
      while (lane < ends.length && ends[lane] > task.startsAt) lane++;
      if (lane === ends.length) ends.push(task.endsAt);
      else ends[lane] = ends[lane] > task.endsAt ? ends[lane] : task.endsAt;
      assign.set(task.id, lane);
    }
    return { laneOf: assign, laneCount: Math.max(1, ends.length) };
  }, [tasks]);

  // --- editing state ---
  const [editing, setEditing] = useState<Task | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [formDay, setFormDay] = useState(day);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [owner, setOwner] = useState(defaultOwner);
  const [linkage, setLinkage] = useState("");
  const [status, setStatus] = useState<TaskStatus>("planned");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [quick, setQuick] = useState("");
  // A drag in progress: which block, whether it is being moved or resized, and how far it has travelled in snapped
  // minutes. The ref carries the truth so the window listeners bind once; the state drives the preview.
  const [drag, setDrag] = useState<{ id: string; mode: "move" | "resize"; delta: number; moved: boolean } | null>(null);
  const dragRef = useRef<{
    id: string;
    mode: "move" | "resize";
    startY: number;
    from: number;
    to: number;
    delta: number;
    moved: boolean;
  } | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);



  const isToday = day === todayKey(timeZone);
  const hours = Array.from({ length: DAY_END_HOUR - DAY_START_HOUR + 1 }, (_, index) => DAY_START_HOUR + index);

  // LAND ON THE CONTENT.
  //
  // The header says "1 thing · 19:30–21:30" and the grid opened at 06:00, so the thing was off-screen and the
  // screen looked empty and broken. Today opens just above now; any other day opens just above its first item; a
  // day with neither opens at eight in the morning rather than at dawn.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const first = tasks.length ? Math.min(...tasks.map((task) => minutesOfDay(task.startsAt, timeZone))) : null;
    const target = isToday && nowMinutes >= DAY_START_HOUR * 60 && nowMinutes <= DAY_END_HOUR * 60
      ? nowMinutes - 45
      : first !== null
        ? first - 30
        : 8 * 60;
    const offset = ((target - DAY_START_HOUR * 60) / 60) * HOUR_PX;
    grid.scrollTop = Math.max(0, offset);
  }, [day, isToday, nowMinutes, tasks, timeZone]);

  function beginAdd(atMinutes?: number) {
    setEditing(null);
    setTitle("");
    setFormDay(day);
    const start = snap(atMinutes ?? Math.max(DAY_START_HOUR * 60, nowMinutes + 30));
    setStartTime(hhmm(start));
    setEndTime(hhmm(Math.min(24 * 60, start + 60)));
    setOwner(defaultOwner);
    setLinkage("");
    setStatus("planned");
    setNotes("");
    setProblem("");
    setOpen(true);
  }

  function beginEdit(task: Task) {
    setEditing(task);
    setTitle(task.title);
    // The task's own day, wherever that is: a task in the wrong day has to be movable, and the form is the
    // only way to move it until dragging exists.
    setFormDay(dayKeyOf(task.startsAt, timeZone));
    setStartTime(clockLabel(task.startsAt, timeZone));
    setEndTime(clockLabel(task.endsAt, timeZone));
    setOwner(task.ownerMemberId);
    setLinkage(task.responsibilityId ?? "");
    setStatus(task.status);
    setNotes(task.notes);
    setProblem("");
    setOpen(true);
  }

  async function save() {
    setProblem("");
    setBusy(true);
    // The form's own day, not the day on screen: moving a task to another day is the whole reason the field
    // exists. An end time at or before the start means the task runs past midnight, so it ends the next day.
    const overnight = endTime <= startTime;
    const input = {
      title,
      notes,
      ownerMemberId: owner,
      responsibilityId: linkage,
      startsAt: zonedISO(formDay, startTime, timeZone),
      endsAt: zonedISO(overnight ? shiftDay(formDay, 1) : formDay, endTime, timeZone),
      kind: "plan",
      status,
    };
    const result = editing ? await updateTask(editing.id, input) : await createTask(event.id, input);
    setBusy(false);
    if (!result.ok) {
      setProblem(result.error);
      return;
    }
    setOpen(false);
    if (formDay !== day) {
      // It went somewhere else: follow it, rather than letting it vanish off the screen.
      setDay(formDay);
      notify(`Moved to ${dayLabel(formDay, timeZone)}.`);
      return;
    }
    notify(editing ? "Changed." : "In the day.");
  }

  async function remove(task: Task) {
    setBusy(true);
    const result = await deleteTask(task.id);
    setBusy(false);
    if (!result.ok) {
      notify(result.error, "error");
      return;
    }
    setOpen(false);
    notify("Taken out of the day.");
  }

  async function quickAdd() {
    const parsed = parseQuickAdd(quick);
    if (!parsed) {
      setProblem("Try “9-11 breakfast at the market”.");
      return;
    }
    setProblem("");
    const result = await createTask(event.id, {
      title: parsed.title,
      notes: "",
      ownerMemberId: defaultOwner,
      responsibilityId: "",
      startsAt: zonedISO(day, hhmm(parsed.start), timeZone),
      endsAt: zonedISO(day, hhmm(parsed.end), timeZone),
      kind: "plan",
      status: "planned",
    });
    if (!result.ok) {
      notify(result.error, "error");
      return;
    }
    setQuick("");
    notify("In the day.");
  }

  // DRAG AND RESIZE.
  //
  // Dragging is a shortcut over the same operation the form performs, as the agreed revision put it. A drag moves a
  // block in snapped quarter hours; the bottom strip changes its length. Nothing is written until the pointer is
  // released, so a mis-drag costs nothing, and a click that never moved is still a click — it opens the form.
  // The gesture's listeners are attached in the press handler, not in an effect after the state change.
  //
  // An effect meant the window only started listening after React had rendered and committed — a frame or two, and
  // sometimes longer under load. A fast flick moves the pointer in that gap and the drag was simply lost: the block
  // stayed put and nothing was written. Attaching synchronously means the very first pointermove counts.
  const gestureRef = useRef<(() => void) | null>(null);

  useEffect(() => () => gestureRef.current?.(), []);

  function beginDrag(task: Task, pointer: React.PointerEvent, mode: "move" | "resize") {
    if (!canManage) return;
    // The resize strip sits inside the block, so its pointerdown bubbles to the block's own handler. Whichever ran
    // first claims the gesture by calling preventDefault; without this check every resize was read as a move.
    if (pointer.defaultPrevented) return;
    pointer.preventDefault();
    pointer.stopPropagation();

    // One gesture at a time: a second press while the first is still down replaces it rather than stacking listeners.
    gestureRef.current?.();

    const start = minutesOfDay(task.startsAt, timeZone);
    const end = minutesOfDay(task.endsAt, timeZone) || start + 60;
    dragRef.current = { id: task.id, mode, startY: pointer.clientY, from: start, to: end, delta: 0, moved: false };
    setDrag({ id: task.id, mode, delta: 0, moved: false });

    function onMove(event: PointerEvent) {
      const active = dragRef.current;
      if (!active) return;
      const raw = ((event.clientY - active.startY) / HOUR_PX) * 60;
      const delta = snap(raw);
      active.delta = delta;
      active.moved = active.moved || Math.abs(event.clientY - active.startY) > 4;
      setDrag({ id: active.id, mode: active.mode, delta, moved: active.moved });
    }

    function detach() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      gestureRef.current = null;
    }

    async function onUp() {
      detach();
      const active = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!active || !active.moved) return;
      const current = tasks.find((item) => item.id === active.id);
      if (!current) return;
      let from = active.from + active.delta;
      let to = active.to + active.delta;
      if (active.mode === "resize") {
        from = active.from;
        to = Math.max(active.from + SNAP_MINUTES, active.to + active.delta);
      }
      from = Math.max(0, Math.min(24 * 60 - SNAP_MINUTES, from));
      to = Math.max(from + SNAP_MINUTES, Math.min(24 * 60, to));
      const result = await updateTask(current.id, {
        title: current.title,
        notes: current.notes,
        ownerMemberId: current.ownerMemberId,
        responsibilityId: current.responsibilityId ?? "",
        startsAt: zonedISO(day, hhmm(from), timeZone),
        endsAt: zonedISO(day, hhmm(to), timeZone),
        kind: current.kind,
        status: current.status,
      });
      if (!result.ok) notify(result.error, "error");
      else notify(active.mode === "resize" ? `Now ends at ${hhmm(to)}.` : `Moved to ${hhmm(from)}.`);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
    gestureRef.current = detach;
  }

  return (
    <div className="day-wrap">
      <div className="day-head">
        <div>
          <p className="eyebrow">The day</p>
          <h3 className="day-title">{dayLabel(day, timeZone)}</h3>
          <p className="micro">
            {tasks.length === 0
              ? "Nothing on this day yet"
              : `${tasks.length} ${tasks.length === 1 ? "thing" : "things"} · ${clockLabel(tasks[0].startsAt, timeZone)}–${clockLabel(tasks[tasks.length - 1].endsAt, timeZone)}`}
          </p>
        </div>
        <div className="day-nav">
          <button type="button" className="icon-btn icon-btn-sm" onClick={() => setDay(shiftDay(day, -1))} aria-label="Previous day">
            <ChevronLeft className="icon" />
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setDay(todayKey(timeZone))} disabled={isToday}>
            Today
          </button>
          <button type="button" className="icon-btn icon-btn-sm" onClick={() => setDay(shiftDay(day, 1))} aria-label="Next day">
            <ChevronRight className="icon" />
          </button>
        </div>
      </div>

      {/* ONE WAY IN.
          There used to be three controls for the same act on this screen: a quick-add field with "Put it in", an
          "+ Add to the day" button beside it, and a third in the empty state. Now the quick-add IS the action — type
          the time and the thing, press Add — and detail lives one link below it. */}
      {canManage ? (
        <form
          className="day-quick"
          onSubmit={(e) => {
            e.preventDefault();
            void quickAdd();
          }}
        >
          <label className="day-quick-field">
            <span className="day-quick-label">Add to this day</span>
            <input
              className="input"
              value={quick}
              onChange={(e) => setQuick(e.target.value)}
              placeholder="Time and what it is — e.g. 9-11 breakfast at the market"
              aria-label="Add something to this day: type a time and what it is"
            />
          </label>
          <button type="submit" className="btn btn-primary btn-sm" disabled={!quick.trim()}>
            <Plus className="icon" /> Add
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => beginAdd()}>
            With details
          </button>
        </form>
      ) : (
        <p className="form-hint">
          Only {whoCan(state, event.id, "manage_responsibilities")} can add things to this day. You can still read it.
        </p>
      )}
      {problem ? <p className="form-error" role="alert">{problem}</p> : null}

      {overlaps.length > 0 ? (
        <p className="day-overlap" role="status">
          {overlaps.length === 1
            ? `“${overlaps[0][0].title}” and “${overlaps[0][1].title}” are both on at ${clockLabel(overlaps[0][0].startsAt, timeZone)}.`
            : `${overlaps.length} pairs of things are on at the same time.`}
        </p>
      ) : null}

      <div
        className="day-grid"
        ref={gridRef}
        tabIndex={0}
        aria-label="Day grid: click an empty hour to add something, arrow keys change the day"
        onClick={(event) => {
          const target = event.target as HTMLElement;
          if (target !== event.currentTarget) return;
          if (!canManage) return;
          const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
          const y = event.clientY - rect.top + (event.currentTarget as HTMLElement).scrollTop;
          const minutes = snap(DAY_START_HOUR * 60 + (y / HOUR_PX) * 60);
          beginAdd(Math.max(DAY_START_HOUR * 60, Math.min(DAY_END_HOUR * 60 - SNAP_MINUTES, minutes)));
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") { event.preventDefault(); setDay(shiftDay(day, -1)); }
          if (event.key === "ArrowRight") { event.preventDefault(); setDay(shiftDay(day, 1)); }
        }}
        style={{ ["--hour" as string]: `${HOUR_PX}px`, height: (DAY_END_HOUR - DAY_START_HOUR) * HOUR_PX }}
      >
        {hours.map((hour) => (
          <div className="day-hour" key={hour} style={{ top: (hour - DAY_START_HOUR) * HOUR_PX }}>
            <span>{String(hour).padStart(2, "0")}:00</span>
          </div>
        ))}

        {isToday && nowMinutes >= DAY_START_HOUR * 60 && nowMinutes <= DAY_END_HOUR * 60 ? (
          <div className="day-now" style={{ top: ((nowMinutes - DAY_START_HOUR * 60) / 60) * HOUR_PX }}>
            <span className="day-now-dot" />
            <span className="day-now-label">{hhmm(nowMinutes)}</span>
          </div>
        ) : null}

        {tasks.map((task, index) => {
          const start = minutesOfDay(task.startsAt, timeZone);
          const end = minutesOfDay(task.endsAt, timeZone) || 24 * 60;
          const top = ((Math.max(start, DAY_START_HOUR * 60) - DAY_START_HOUR * 60) / 60) * HOUR_PX;
          const height = Math.max(((end - Math.max(start, DAY_START_HOUR * 60)) / 60) * HOUR_PX, 26);
          const profile = profileOf(task.ownerMemberId);
          const collides = overlaps.some(([a, b]) => a.id === task.id || b.id === task.id);
          const live = isToday && nowMinutes >= start && nowMinutes < end;
          // Overlapping blocks sit side by side rather than on top of each other: a lane is the first column
          // whose last block has already finished. Without this, two things at once cover each other and the
          // one underneath cannot even be clicked.
          const lane = laneOf.get(task.id) ?? 0;
          return (
            <button
              type="button"
              key={task.id}
              className={`day-task${height < 54 ? " is-short" : ""}${live ? " is-live" : ""}${task.status === "done" ? " is-done" : ""}${collides ? " is-colliding" : ""}`}
              style={{
                top,
                // The resize preview replaces the height; the move preview translates the block. Both are previews:
                // nothing is written until the pointer is released.
                height: drag?.id === task.id && drag.mode === "resize"
                  ? Math.max(26, height + (drag.delta / 60) * HOUR_PX)
                  : height,
                left: `calc(74px + (100% - 84px) * ${lane / laneCount})`,
                width: `calc((100% - 84px) / ${laneCount})`,
                transform: drag?.id === task.id && drag.mode === "move" && drag.delta
                  ? `translateY(${(drag.delta / 60) * HOUR_PX}px)`
                  : undefined,
                zIndex: drag?.id === task.id ? 20 : undefined,
              }}
              onClick={() => (canManage ? beginEdit(task) : undefined)}
              onPointerDown={(event) => beginDrag(task, event, "move")}
              data-dragging={drag?.id === task.id && drag.moved ? "true" : undefined}
              aria-label={`${task.title}, ${clockLabel(task.startsAt, timeZone)} to ${clockLabel(task.endsAt, timeZone)}, ${profile?.name ?? "unassigned"}`}
            >
              <span className="day-task-time">{clockLabel(task.startsAt, timeZone)}–{clockLabel(task.endsAt, timeZone)}</span>
              <span className="day-task-title">{task.title}</span>
              <span className="day-task-meta">
                {profile ? <Avatar profile={profile} size="sm" /> : null}
                {profile?.name.split(" ")[0] ?? "—"}
                {task.responsibilityId ? <span className="day-task-link"> · duty</span> : null}
                {task.status !== "planned" ? <span className="day-task-status"> · {TASK_LABELS[task.status]}</span> : null}
              </span>
              {canManage ? (
                <span
                  className="day-task-resize"
                  aria-hidden="true"
                  onPointerDown={(event) => beginDrag(task, event, "resize")}
                />
              ) : null}
            </button>
          );
        })}

        {tasks.length === 0 ? (
          <div className="day-empty">
            <p className="micro">Nothing in this day. Add the first thing above.</p>
          </div>
        ) : null}
      </div>

      {open ? (
        <div className="day-form card">
          <div className="card-head">
            <h4 className="section-title">{editing ? "Change this" : "Add to the day"}</h4>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
          <div className="form-grid">
            <label className="field" style={{ gridColumn: "1 / -1" }}>
              <span>What is happening</span>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Breakfast at the market" autoFocus />
            </label>
            <label className="field">
              <span>Day</span>
              <input
                className="input"
                type="date"
                value={formDay}
                min={event.startDate}
                max={event.endDate || event.startDate}
                onChange={(e) => setFormDay(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Starts</span>
              <input className="input" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} step={300} />
            </label>
            <label className="field">
              <span>Ends</span>
              <input className="input" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} step={300} />
            </label>
            <label className="field">
              <span>Who is on it</span>
              <select className="input" value={owner} onChange={(e) => setOwner(e.target.value)}>
                {members.map((member) => {
                  const profile = state.profiles.find((item) => item.id === member.profileId);
                  return (
                    <option key={member.id} value={member.id}>
                      {profile?.name ?? member.id}
                      {member.id === ownerMember?.id ? " (plan owner)" : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            <label className="field">
              <span>Status</span>
              <select className="input" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
                {(Object.keys(TASK_LABELS) as TaskStatus[]).map((value) => (
                  <option key={value} value={value}>{TASK_LABELS[value]}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>From a duty (optional)</span>
              <select className="input" value={linkage} onChange={(e) => setLinkage(e.target.value)}>
                <option value="">Not from one</option>
                {responsibilities.map((item) => (
                  <option key={item.id} value={item.id}>{item.title}</option>
                ))}
              </select>
            </label>
            <label className="field" style={{ gridColumn: "1 / -1" }}>
              <span>Notes</span>
              <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="The long table at the back." />
            </label>
          </div>
          <div className="form-actions">
            {editing ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void remove(editing)} disabled={busy} style={{ color: "var(--terra)", marginRight: "auto" }}>
                <Trash2 className="icon" /> Take it out
              </button>
            ) : null}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void save()} disabled={busy || !title.trim()}>
              {busy ? "Saving…" : editing ? "Save" : "Put it in"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
