"use client";

import { useState, startTransition } from "react";
import { useToast } from "@/components/ui/toast";

// The set as blocks on a calendar: days across, hours down, one block per activity.
//
// Two gestures, on purpose:
//
//   drag and drop, for a mouse. The block carries its id; the cell it is dropped on carries a day and
//   an hour; the action does the rest.
//   pick up, put down, for a phone. Tap a block and it lifts, tap a slot and it lands. Dragging a block
//   across a scrolling grid on a touch screen fights the scroll, and this is a page people open on a
//   phone in a car park.
//
// Nothing here is the only way to do anything: the list below the board still has the day menu and the
// tick boxes, and those work with no JavaScript at all. This is the pleasant way, not the required one.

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

const HOURS = Array.from({ length: 15 }, (_, i) => i + 8); // 08:00 to 22:00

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
  // What is in the air, and what has just been put down but not yet confirmed by the server. The block
  // shows the new slot straight away: a drag that appears to do nothing for a third of a second reads
  // as a drag that failed.
  const [lifted, setLifted] = useState<string | null>(null);
  const [liftedPerson, setLiftedPerson] = useState<string | null>(null);
  const [pending, setPending] = useState<{ id: string; day: number; hour: number } | null>(null);
  // What just happened, kept here rather than in a toast. The action revalidates the layout, the toast
  // provider lives in that layout, and a toast raised at the same moment loses the race and vanishes -
  // which is exactly the "nothing happened" this message exists to prevent. State on this component
  // survives the redraw.
  const [note, setNote] = useState<string | null>(null);

  // A gesture that does nothing must say why. This is the difference between a broken page and a page
  // that needs something: the first is a bug hunt, the second is a job to do.
  const explain = (result: "ok" | "needs-migration" | "no" | "failed") => {
    if (result === "needs-migration") setNote("That needs a database change that has not been run yet.");
    else if (result === "no") setNote("That one cannot be changed.");
    else if (result === "failed") setNote("That did not go through. Reload the page and try again.");
    else setNote("Saved");
    // The quiet word at the bottom as well, when it survives the redraw.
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

  return (
    <div className="flex flex-col gap-3">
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
              // Firefox will not start a drag unless the drag carries data. Nothing reads this - the id
              // travels in the state above - but without it the block never leaves the ground there.
              e.dataTransfer.setData("text/plain", t.id);
              e.dataTransfer.effectAllowed = "copy";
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
            <HourRow key={hour} hour={hour} days={days} activities={activities} nameOf={nameOf} slotOf={slotOf} lifted={lifted} liftedPerson={liftedPerson} setLifted={setLifted} place={place} put={put} />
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
}) {
  return (
    <>
      <span className="num text-xs text-muted pt-1 text-right pr-2">{String(hour).padStart(2, "0")}:00</span>
      {days.map((d) => {
        const here = activities.filter((a) => {
          const at = slotOf(a);
          return at.day === d.day && at.hour === hour;
        });
        const armed = Boolean(lifted || liftedPerson);
        return (
          <div
            key={`${d.day}-${hour}`}
            data-slot={`${d.day}-${hour}`}
            onDragOver={(e) => {
              if (lifted || liftedPerson) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              // A block is let go of here, so this slot is where it goes. A person is dropped on a
              // block rather than on a slot, because a slot can hold two activities and "into which
              // one" would be a guess.
              if (lifted) place(lifted, d.day, hour);
            }}
            onClick={() => {
              if (lifted) place(lifted, d.day, hour);
            }}
            className={`min-h-[2.6rem] rounded-lg border p-1 flex flex-col gap-1 ${armed ? "border-accent bg-accent/5" : "border-rule"}`}
          >
            {here.map((a) => (
              <div
                key={a.id}
                draggable
                data-activity={a.id}
                onDragStart={(e) => {
                  // As above: a drag with no data in it does not start in Firefox.
                  e.dataTransfer.setData("text/plain", a.id);
                  e.dataTransfer.effectAllowed = "move";
                  setLifted(a.id);
                }}
                onDragOver={(e) => {
                  if (liftedPerson) e.preventDefault();
                }}
                onDrop={(e) => {
                  // A person dropped on a block goes into that block. Only an optional one takes names:
                  // everybody coming is in the others, and the action refuses them anyway.
                  if (!liftedPerson) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (a.signup) put(liftedPerson, a.id, true);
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
                      {a.goingIds.length === 0 ? "nobody yet" : a.goingIds.map(nameOf).join(", ")}
                      {a.cost ? ` · ${a.cost}` : ""}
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
                        ×
                      </button>
                    ))}
                  </span>
                ) : (
                  <span className="block opacity-70">everyone · {a.people}</span>
                )}
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}
