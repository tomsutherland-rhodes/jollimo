"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { addToBlockQuiet, moveBlockQuiet } from "@/app/(app)/e/[id]/edit/actions";

// Dragging the blocks, on top of the forms that already move them.
//
// This is an ENHANCEMENT and it is built as one. Every move here is also a form on the card, and the
// forms are server-rendered: a browser with no JavaScript, a keyboard, or a pointer that cannot drag
// loses nothing but the shortcut. That ordering is not politeness — WCAG 2.2 SC 2.5.7 (AA) requires a
// single-pointer path that does not drag, and the criterion's own example is a task board that offers
// a menu on each card.
//
// Three things it does NOT do, all of them deliberate:
//
//   It does not render the cards. They arrive as children, server-rendered, so the forms inside them
//   keep working without scripts and the client bundle never has to know what a block looks like.
//   It does not decide anything about a move. It posts the same two positions the menu posts to the
//   same action, so the drag cannot drift from the form.
//   It does not move the block itself. The server owns the plan; the drag says where, and the board
//   redraws when the answer comes back. Optimism here would mean rendering the cards in the client,
//   which is what would cost the no-JavaScript path — so the trade is made the other way.

const HANDLE_HINT =
  "To move a block, press space or enter to pick it up, use the arrow keys to choose where it goes, and press space or enter again to drop it. Escape puts it back.";

const ANNOUNCEMENTS: Announcements = {
  onDragStart: ({ active }) => `Picked up ${name(active.data.current)}. ${HANDLE_HINT}`,
  onDragOver: ({ over }) => (over ? `Over ${place(over.data.current)}.` : "Not over anywhere a block can go."),
  onDragEnd: ({ over }) => (over ? `Dropped on ${place(over.data.current)}.` : "Let go, and nothing was moved."),
  onDragCancel: () => "Put back. Nothing was moved.",
};

function name(data: unknown): string {
  const label = (data as { label?: string } | undefined)?.label;
  return label ? `“${label}”` : "a block";
}

function place(data: unknown): string {
  const label = (data as { label?: string } | undefined)?.label;
  return label ?? "a place";
}

/**
 * Which target a thing is over: the one under the pointer, and the nearest one when there is no
 * pointer — and only the ones that will have it.
 *
 * Three rules in one, and each is needed. The row under the POINTER is what somebody dropping a block
 * means, rather than "nearest row centre": the grip is at the LEFT of a card, so a card dragged by it
 * sits about eighty pixels to the right of the finger or cursor, which is enough to hand the drop to
 * the next column along. A board has two kinds of target on it — rows take blocks, cards take people —
 * so every droppable says what it accepts and the wrong kind is not a candidate at all. And a keyboard
 * drag has no pointer, so that case falls back to the nearest accepting target.
 */
const overThePointer: CollisionDetection = (args) => {
  const kind = (args.active.data.current as { kind?: string } | undefined)?.kind;

  // What each droppable accepts comes from the droppable itself, through the ref it registered with —
  // NOT from `collision.data`, which is dnd-kit's own bookkeeping about the hit rather than the data
  // the droppable was created with. Reading the wrong one is a filter that rejects everything, which
  // looks exactly like a board where nothing can be dropped on anything.
  const accepts = new Map(
    args.droppableContainers.map((container) => [
      container.id,
      (container.data.current as { accepts?: string } | undefined)?.accepts,
    ]),
  );
  const takes = (collision: { id: string | number }) => accepts.get(collision.id) === kind;

  const within = pointerWithin(args).filter(takes);
  return within.length ? within : closestCenter(args).filter(takes);
};

/** What a gesture answers with when it did not work. The words match the actions', not a new set. */
const WORD: Record<string, string> = {
  "no-block": "That block is not on the plan any more, so nothing was changed. Reload the page to see where things are.",
  "no-day": "That day is not on this event any more, so nothing was moved.",
  everyone:
    "Everybody is already on that one, so there is nobody to add. Open Who's in on the card to put it on some of us instead.",
};

/** What is being carried: a block, or a person on their way onto one. */
interface Carried {
  kind: "block" | "person";
  label: string;
  fromDay?: number | "pool";
  fromIndex?: number;
  personId?: string;
}

export function BoardCanvas({ eventId, children }: { eventId: string; children: ReactNode }) {
  const [carrying, setCarrying] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [ready, setReady] = useState(false);
  const [pending, startTransition] = useTransition();

  // The handles and the drag affordances appear only once this has run, so a browser with no
  // JavaScript is never shown a grip that would do nothing.
  useEffect(() => setReady(true), []);

  const sensors = useSensors(
    // A mouse starts dragging after a few pixels; a finger has to hold still first, or every scroll of
    // a board taller than the screen would pick a block up instead. Two sensors rather than one
    // pointer sensor, because those are two different answers to the same question.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    // Space or enter to pick up, arrows to move, space or enter to drop, escape to put it back. The
    // menu on each card is still the keyboard path that matters; this is the same idea in place.
    useSensor(KeyboardSensor),
  );

  function onDragStart(event: DragStartEvent) {
    if (pending) return;
    setSaid("");
    setCarrying(name(event.active.data.current));
  }

  /** One place where a gesture's answer is turned into something the board says. */
  function say(word: string) {
    setSaid(word === "ok" ? "" : (WORD[word] ?? "That did not go through. Nothing was changed."));
  }

  function onDragEnd(event: DragEndEvent) {
    const carried = event.active.data.current as Carried | undefined;
    const over = event.over?.data.current as
      | { accepts?: string; toDay?: number | "pool"; toSlot?: string | null; fromDay?: number | "pool"; fromIndex?: number }
      | undefined;

    setCarrying(null);

    // A person, on their way onto a block. The card they land on is the block; the person is added to
    // whoever is already on it.
    if (carried?.kind === "person") {
      if (over?.accepts !== "person" || over.fromDay === undefined || over.fromIndex === undefined) {
        setSaid("A name goes onto a block. Nothing was changed.");
        return;
      }

      const form = new FormData();
      form.set("eventId", eventId);
      form.set("fromDay", String(over.fromDay));
      form.set("fromIndex", String(over.fromIndex));
      form.set("personId", String(carried.personId));

      startTransition(async () => {
        try {
          say(await addToBlockQuiet(form));
        } catch {
          setSaid("That did not go through. Reload the page and try again.");
        }
      });
      return;
    }

    if (carried?.fromDay === undefined || carried.fromIndex === undefined) {
      setSaid("That block cannot be moved from here.");
      return;
    }
    if (over?.toDay === undefined) {
      setSaid("That is not somewhere a block can go, so nothing was moved.");
      return;
    }

    // The same fields the menu's form posts, to the same action. A drag that lands where it started is
    // still sent: it is the move that puts a block at the end of its row, which is how a row is
    // reordered.
    const form = new FormData();
    form.set("eventId", eventId);
    form.set("fromDay", String(carried.fromDay));
    form.set("fromIndex", String(carried.fromIndex));
    form.set("toDay", String(over.toDay));
    form.set("toSlot", over.toSlot ?? "");

    startTransition(async () => {
      try {
        say(await moveBlockQuiet(form));
      } catch {
        // A dropped call — a page left open across a deployment, a connection that went away — rejects
        // rather than answering, and an unhandled rejection here would look exactly like a block that
        // refused to move. Nine tenths of "the drag is broken" is this.
        setSaid("That did not go through. Reload the page and try again.");
      }
    });
  }

  return (
    <div data-drag-ready={ready ? "1" : undefined} data-busy={pending ? "1" : undefined}>
      <p className="pl-board-status" role="status">
        {pending ? "Moving…" : said}
      </p>

      <DndContext
        id="board"
        sensors={sensors}
        // The row under the pointer, falling back to the nearest one for the keyboard.
        collisionDetection={overThePointer}
        accessibility={{ announcements: ANNOUNCEMENTS, screenReaderInstructions: { draggable: HANDLE_HINT } as ScreenReaderInstructions }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setCarrying(null)}
      >
        {children}

        {/* What is being carried follows the pointer. The card in the row stays where it is, dimmed,
            until the server says the move went through. */}
        <DragOverlay dropAnimation={null}>
          {carrying ? <div className="pl-drag-ghost">{carrying}</div> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

/**
 * A block: something to pick up, and somewhere a name can land.
 *
 * Both hooks on one element rather than two wrappers, because that is what a card is — a thing that
 * moves, and a place that accepts a person. They cannot be confused with each other: the draggable
 * says `kind`, the droppable says what it `accepts`, and the collision rule matches the two.
 */
export function DraggableBlock({
  label,
  fromDay,
  fromIndex,
  children,
}: {
  label: string;
  fromDay: number | "pool";
  fromIndex: number;
  children: ReactNode;
}) {
  const drag = useDraggable({
    id: `block-${fromDay}-${fromIndex}`,
    data: { kind: "block", label, fromDay, fromIndex },
  });
  const drop = useDroppable({
    id: `onto-${fromDay}-${fromIndex}`,
    data: { accepts: "person", fromDay, fromIndex, label },
  });

  return (
    <div
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      className={`pl-drag${drag.isDragging ? " is-dragging" : ""}${drop.isOver ? " is-over" : ""}`}
      data-block={label}
      data-from-day={String(fromDay)}
      data-from-index={String(fromIndex)}
    >
      <button
        type="button"
        className="pl-drag-handle"
        aria-label={`Move ${label}`}
        {...drag.listeners}
        {...drag.attributes}
      >
        <GripVertical size={16} aria-hidden />
      </button>
      <div className="pl-drag-body">{children}</div>
    </div>
  );
}

/** A row a block can be let go of: a day and one of its parts, or the tray. */
export function DroppableRow({
  toDay,
  toSlot,
  label,
  children,
}: {
  toDay: number | "pool";
  toSlot?: string | null;
  label: string;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `row-${toDay}-${toSlot ?? "anytime"}`,
    data: { accepts: "block", toDay, toSlot: toSlot ?? null, label },
  });

  return (
    <div
      ref={setNodeRef}
      className={`pl-row${isOver ? " is-over" : ""}`}
      data-to-day={String(toDay)}
      data-to-slot={toSlot ?? ""}
      data-to={label}
    >
      {children}
    </div>
  );
}

/**
 * A person, on their way onto a block.
 *
 * The name itself is what is picked up — there is no grip to find on something this small — and the
 * card's own Who's in form is the path that works with no scripts and on a keyboard.
 */
export function DraggablePerson({ id, name }: { id: string; name: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `person-${id}`,
    data: { kind: "person", label: name, personId: id },
  });

  return (
    <span
      ref={setNodeRef}
      className={`pl-person${isDragging ? " is-dragging" : ""}`}
      data-person={name}
      {...listeners}
      {...attributes}
    >
      {name}
    </span>
  );
}
