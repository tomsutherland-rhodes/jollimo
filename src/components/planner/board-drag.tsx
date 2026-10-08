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
import { moveBlockQuiet } from "@/app/(app)/e/[id]/edit/actions";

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
 * Which row a block is over: the one under the pointer, and the nearest one when there is no pointer.
 *
 * The row under the pointer is what somebody dropping a block means, and it has to be the rule rather
 * than "nearest row centre" — the grip is at the LEFT of a card, so a card dragged by it sits about
 * eighty pixels to the right of the finger or cursor, which is enough to hand the drop to the next
 * column along. A keyboard drag has no pointer at all, so that case falls back to the nearest centre.
 */
const overThePointer: CollisionDetection = (args) => {
  const within = pointerWithin(args);
  return within.length ? within : closestCenter(args);
};

/** What a gesture answers with when it did not work. The words match the action's, not a new set. */
const WORD: Record<string, string> = {
  "no-block": "That block is not on the plan any more, so nothing was moved. Reload the page to see where things are.",
  "no-day": "That day is not on this event any more, so nothing was moved.",
};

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

  function onDragEnd(event: DragEndEvent) {
    const from = event.active.data.current as
      | { fromDay?: number | "pool"; fromIndex?: number }
      | undefined;
    const to = event.over?.data.current as
      | { toDay?: number | "pool"; toSlot?: string | null }
      | undefined;

    setCarrying(null);

    if (from?.fromDay === undefined || from.fromIndex === undefined) {
      setSaid("That block cannot be moved from here.");
      return;
    }
    if (to?.toDay === undefined) {
      setSaid("That is not somewhere a block can go, so nothing was moved.");
      return;
    }

    // The same fields the menu's form posts, to the same action. A drag that lands where it started is
    // still sent: it is the move that puts a block at the end of its row, which is how a row is
    // reordered.
    const form = new FormData();
    form.set("eventId", eventId);
    form.set("fromDay", String(from.fromDay));
    form.set("fromIndex", String(from.fromIndex));
    form.set("toDay", String(to.toDay));
    form.set("toSlot", to.toSlot ?? "");

    startTransition(async () => {
      try {
        const word = await moveBlockQuiet(form);
        setSaid(word === "ok" ? "" : (WORD[word] ?? "That did not go through. Nothing was moved."));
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

/** A block, pickable. The card itself is the children — this only adds something to grab. */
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
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `block-${fromDay}-${fromIndex}`,
    data: { label, fromDay, fromIndex },
  });

  return (
    <div
      ref={setNodeRef}
      className={`pl-drag${isDragging ? " is-dragging" : ""}`}
      data-block={label}
      data-from-day={String(fromDay)}
      data-from-index={String(fromIndex)}
    >
      <button
        type="button"
        className="pl-drag-handle"
        aria-label={`Move ${label}`}
        {...listeners}
        {...attributes}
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
    data: { toDay, toSlot: toSlot ?? null, label },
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
