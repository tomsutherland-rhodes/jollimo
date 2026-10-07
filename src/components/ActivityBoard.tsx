"use client";

import { startTransition, useRef, useState, type DragEvent as ReactDragEvent } from "react";
import { useToast } from "@/components/ui/toast";

// The set as blocks on a calendar: days across, hours down, one block per activity.
//
// Two gestures, on purpose:
//
//   drag and drop, for a mouse. The block carries its id IN THE DRAG, and a slot allows the drop based
//   on what the drag is carrying - never on React state. That is not a style choice. During a native
//   drag the browser runs its own event loop, and a state update made in dragstart can be deferred
//   until after the drag is over; so a dragover handler that asks "is anything lifted?" is told no for
//   the entire drag, never calls preventDefault, and the drop is refused. That was the bug: "it tries,
//   but when I drop in the time square, nothing happens."
//
//   pick up, put down, for a phone. Tap a block and it lifts, tap a slot and it lands. Dragging a block
//   across a scrolling grid on a touch screen fights the scroll, and HTML5 dragging does not exist on
//   touch at all, which is why this path is the one that matters on a phone in a car park.
//
// Nothing here is the only way to do anything: the list below the board still has the day menu, the
// time field and the tick boxes, and those work with no JavaScript at all.

export interface BoardActivity {
  id: string;
  day: number;
  time: string;
  what: string;
  signup: boolean;
  goingIds: string[];
  place: string | null;
  people: number;
  cost: string | null;
}

export interface BoardTraveller {
  id: string;
  name: string;
}

// Custom types, so a slot can tell an activity from a person without asking React anything. The
// browser lowercases these, and they are readable in a dragover - which is what makes the drop legal.
const ACTIVITY_MIME = "application/x-jollimo-activity";
const PERSON_MIME = "application/x-jollimo-person";

const HOURS = Array.from({ length: 15 }, (_, i) => i + 8); // 08:00 to 22:00

const nothingLifted = () => {
  for (const el of Array.from(document.querySelectorAll("[data-over]"))) el.removeAttribute("data-over");
};

export function ActivityBoard({
  eventId,
  days,
  activities,
  travellers,
  move,
  setGoing,
}: {
  eventId: string;
  days: { day: number; label: string }[];
  activities: BoardActivity[];
  travellers: BoardTraveller[];
  move: (fd: FormData) => Promise<"ok" | "needs-migration" | "no">;
  setGoing: (fd: FormData) => Promise<"ok" | "needs-migration" | "no">;
}) {
  const { say } = useToast();
  // Lifted by a tap, which is React's business.
  const [lifted, setLifted] = useState<string | null>(null);
  const [liftedPerson, setLiftedPerson] = useState<string | null>(null);
  // Lifted by a drag, which is the browser's business and must be readable synchronously.
  const draggingActivity = useRef<string | null>(null);
  const draggingPerson = useRef<string | null>(null);
  // What has just been put down but not yet confirmed by the server. The block shows the new slot
  // straight away: a move that appears to do nothing for a third of a second reads as a move that failed.
  const [pending, setPending] = useState<{ id: string; day: number; hour: number } | null>(null);
  // What just happened, kept here rather than in a toast. The action revalidates the layout, the toast
  // provider lives in that layout, and a toast raised at the same moment loses the race and vanishes -
  // which is exactly the "nothing happened" this message exists to prevent. State on this component
  // survives the redraw.
  const [note, setNote] = useState<string | null>(null);

  // A gesture that does nothing must say why. This is the difference between a broken page and a page
  // that needs something: the first is a bug hunt, the second is a job to do.
  const tell = (text: string) => setNote(text);

  const explain = (result: "ok" | "needs-migration" | "no" | "failed") => {
    if (result === "needs-migration") setNote("That needs a database change that has not been run yet.");
    else if (result === "no") setNote("That one cannot be changed.");
    else if (result === "failed") setNote("That did not go through. Reload the page and try again.");
    else setNote("Saved");
    if (result === "ok") say("Saved");
  };

  const slotOf = (a: BoardActivity) => (pending?.id === a.id ? pending : { id: a.id, day: a.day, hour: Number(a.time.slice(0, 2)) });

  function place(activityId: string, day: number, hour: number) {
    setLifted(null);
    const a = activities.find((x) => x.id === activityId);
    if (!a) return;
    const at = slotOf(a);
    if (at.day === day && at.hour === hour) return;
    setPending({ id: activityId, day, hour });
    const fd = new FormData();
    fd.set("event", eventId);
    fd.set("activity", activityId);
    fd.set("day", String(day));
    fd.set("hour", String(hour));
    startTransition(() => {
      void Promise.resolve(move(fd))
        .then((result) => {
          setPending(null);
          explain(result ?? "ok");
        })
        // A tab left open across a deployment cannot reach the server's actions at all: Next refuses the
        // call and the promise rejects. Silence here would look exactly like a broken board, and a
        // reload fixes it, so say that.
        .catch(() => {
          setPending(null);
          explain("failed");
        });
    });
  }

  function put(personId: string, activityId: string, on: boolean) {
    setLiftedPerson(null);
    const fd = new FormData();
    fd.set("event", eventId);
    fd.set("activity", activityId);
    fd.set("traveller", personId);
    fd.set("on", on ? "1" : "0");
    startTransition(() => {
      void Promise.resolve(setGoing(fd))
        .then((result) => explain(result ?? "ok"))
        .catch(() => explain("failed"));
    });
  }

  const nameOf = (id: string) => travellers.find((t) => t.id === id)?.name ?? "Someone";

  // The board is taller than a laptop screen, which is fine for reading and useless for dragging: the
  // slot you want is often off the edge. So a drag near the top or bottom edge scrolls the page, the way
  // every other drag in every other program does.
  function edgeScroll(clientY: number) {
    const margin = 110;
    if (clientY < margin) window.scrollBy(0, -16);
    else if (clientY > window.innerHeight - margin) window.scrollBy(0, 16);
  }

  return (
    <div className="flex flex-col gap-3" onDragEnd={() => { nothingLifted(); draggingActivity.current = null; draggingPerson.current = null; setLifted(null); setLiftedPerson(null); }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="eyebrow">Who is in what</span>
        <span className={`text-xs ${note && note !== "Saved" ? "text-late" : "text-muted"}`} data-board-note>
          {lifted || liftedPerson ? "Now tap the slot you want it in." : note ?? "Drag a block to another slot, or tap it and then tap the slot. Drag a name onto an optional activity."}
        </span>
        {travellers.map((t) => (
          <button
            key={t.id}
            type="button"
            draggable
            data-chip={t.id}
            onDragStart={(e) => {
              // Firefox starts no drag at all without data in it, and the data is how the activity below
              // knows a person is coming rather than another activity.
              e.dataTransfer.setData(PERSON_MIME, t.id);
              e.dataTransfer.setData("text/plain", t.name);
              e.dataTransfer.effectAllowed = "copy";
              draggingPerson.current = t.id;
              setLiftedPerson(t.id);
            }}
            onClick={() => setLiftedPerson(liftedPerson === t.id ? null : t.id)}
            className={`btn btn-sm ${liftedPerson === t.id ? "btn-solid" : ""}`}
            aria-pressed={liftedPerson === t.id}
          >
            {t.name}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[36rem] grid gap-1" style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(9rem, 1fr))` }}>
          <span />
          {days.map((d) => (
            <span key={d.day} className="eyebrow text-center">
              {d.label}
            </span>
          ))}
          {HOURS.map((hour) => (
            <HourRow
              key={hour}
              hour={hour}
              days={days}
              activities={activities}
              nameOf={nameOf}
              slotOf={slotOf}
              lifted={lifted}
              liftedPerson={liftedPerson}
              setLifted={setLifted}
              place={place}
              put={put}
              tell={tell}
              edgeScroll={edgeScroll}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// One hour, all the days: the row of the grid. Split out so the board itself stays readable.
function HourRow({
  hour,
  days,
  activities,
  nameOf,
  slotOf,
  lifted,
  liftedPerson,
  setLifted,
  place,
  put,
  tell,
  edgeScroll,
}: {
  hour: number;
  days: { day: number; label: string }[];
  activities: BoardActivity[];
  nameOf: (id: string) => string;
  slotOf: (a: BoardActivity) => { id: string; day: number; hour: number };
  lifted: string | null;
  liftedPerson: string | null;
  setLifted: (id: string | null) => void;
  place: (activityId: string, day: number, hour: number) => void;
  put: (personId: string, activityId: string, on: boolean) => void;
  tell: (text: string) => void;
  edgeScroll: (clientY: number) => void;
}) {
  // What a drag is carrying, asked of the drag itself. A dragover may read the types and may not read
  // the data; the drop may read the data, and does.
  const dragTypes = (e: ReactDragEvent) => e.dataTransfer?.types ?? [];
  const carryingActivity = (e: ReactDragEvent) => dragTypes(e).includes(ACTIVITY_MIME);
  const carryingPerson = (e: ReactDragEvent) => dragTypes(e).includes(PERSON_MIME);

  return (
    <>
      <span className="num text-xs text-muted pt-1 text-right pr-2">{String(hour).padStart(2, "0")}:00</span>
      {days.map((d) => {
        const here = activities.filter((a) => {
          const at = slotOf(a);
          return at.day === d.day && at.hour === hour;
        });
        return (
          <div
            key={`${d.day}-${hour}`}
            data-slot={`${d.day}-${hour}`}
            className="board-slot min-h-[2.6rem] rounded-lg border border-rule p-1 flex flex-col gap-1"
            onDragOver={(e) => {
              // The drop is allowed whenever the drag is one of ours. No state, no re-render, no race.
              if (!carryingActivity(e) && !carryingPerson(e)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = carryingPerson(e) ? "copy" : "move";
              e.currentTarget.setAttribute("data-over", "1");
              edgeScroll(e.clientY);
            }}
            onDragLeave={(e) => e.currentTarget.removeAttribute("data-over")}
            onDrop={(e) => {
              e.preventDefault();
              e.currentTarget.removeAttribute("data-over");
              const activityId = e.dataTransfer.getData(ACTIVITY_MIME);
              const personId = e.dataTransfer.getData(PERSON_MIME);
              if (activityId) place(activityId, d.day, hour);
              // A person needs an activity to belong to, not a slot. One activity in the slot settles it;
              // two or more means a guess, and a guess here would put somebody into the wrong thing. So it
              // says which to do instead of doing nothing, because doing nothing is indistinguishable from
              // a broken board - which is exactly how it was read.
              else if (personId) {
                if (here.length === 1 && here[0].signup) put(personId, here[0].id, true);
                else if (here.length === 1) tell("Everyone coming is already in that one. Tick it optional to name people.");
                else tell(`${here.length} activities are in that slot. Drop the name on the one you mean.`);
              }
            }}
            onClick={() => {
              if (lifted) place(lifted, d.day, hour);
            }}
          >
            {here.map((a) => (
              <div
                key={a.id}
                draggable
                data-activity={a.id}
                onDragStart={(e) => {
                  e.dataTransfer.setData(ACTIVITY_MIME, a.id);
                  e.dataTransfer.setData("text/plain", a.what);
                  e.dataTransfer.effectAllowed = "move";
                  setLifted(a.id);
                }}
                onDragOver={(e) => {
                  if (!carryingPerson(e)) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                  e.currentTarget.setAttribute("data-over", "1");
                  edgeScroll(e.clientY);
                }}
                onDragLeave={(e) => e.currentTarget.removeAttribute("data-over")}
                onDrop={(e) => {
                  // A person dropped on a block goes into that block. An activity dropped on a block is
                  // not handled here: it bubbles to the slot, which is where a time comes from.
                  const personId = e.dataTransfer.getData(PERSON_MIME);
                  if (!personId) return;
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.removeAttribute("data-over");
                  if (a.signup) put(personId, a.id, true);
                  else tell("Everyone coming is already in that one. Tick it optional to name people.");
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (liftedPerson) {
                    put(liftedPerson, a.id, true);
                    return;
                  }
                  setLifted(lifted === a.id ? null : a.id);
                }}
                className={`rounded-md px-2 py-1 text-xs cursor-grab ${lifted === a.id ? "bg-accent text-white" : a.signup ? "bg-shade" : "bg-paper border border-rule"}`}
                title={a.place ?? undefined}
              >
                <span className="flex items-baseline gap-1.5">
                  <span className="num text-[10px] opacity-70">{a.time}</span>
                  <span className="font-medium">{a.what}</span>
                </span>
                {a.signup ? (
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
                    <span className="opacity-80">
                      {/* How many, then who. A slot takes as many people as want to come, and a block that
                          only listed names would make a busy one unreadable. */}
                      {a.goingIds.length === 0 ? "nobody yet" : [a.people + " in", a.goingIds.map(nameOf).join(", ")].join(" · ")}
                      {a.cost ? ` 路 ${a.cost}` : ""}
                    </span>
                    {a.goingIds.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          put(id, a.id, false);
                        }}
                        className="opacity-60 hover:opacity-100"
                        aria-label={`Take ${nameOf(id)} out of ${a.what}`}
                      >
                        脳
                      </button>
                    ))}
                  </span>
                ) : (
                  <span className="block opacity-70">everyone 路 {a.people}</span>
                )}
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}

