import { SEATS } from "@/lib/knowledge/seats";
import type { Seat, SeatKey } from "@/lib/types";

// What a role is called on one event.
//
// Jollimo names the ten roles, and an organiser can rename any of them: one person's Treasurer is
// another's Money person, and a braai has no Programme. The rename lives on that event's own seat
// row, and everything that shows a role to a person goes through here — so renaming it changes it
// everywhere, rather than on the one page that remembered to look.

// Loosely typed on purpose: some callers pass the whole seat row, others pass just the key from a
// component that was handed a trimmed-down list.
type Named = { key: SeatKey; name?: string | null; short?: string | null; brief?: string | null };

function custom(seats: Named[] | null | undefined, key: SeatKey): string | null {
  return seats?.find((s) => s.key === key)?.name?.trim() || null;
}

/** The role's name on this event: what the organiser called it, or Jollimo's name for it. */
export function seatLabel(seats: Named[] | null | undefined, key: SeatKey): string {
  return custom(seats, key) ?? SEATS[key].name;
}

/**
 * The same, for the middle of a sentence — "you are still holding Safety yourself".
 *
 * A name the organiser typed keeps its own capitalisation, because they may have written something
 * that should not be flattened ("Treasurer & CRM"). Only Jollimo's own names are lowercased, which
 * is what those sentences have always done.
 */
export function seatLabelLower(seats: Named[] | null | undefined, key: SeatKey): string {
  return custom(seats, key) ?? SEATS[key].name.toLowerCase();
}

/**
 * The same for the one line under the role's name — "Runs the whole thing", "Food and drink".
 *
 * Written per event, because the same role is a different thing at a different do: on a trip the ops
 * seat is driving the van, not setting up a venue.
 */
export function seatShort(seats: Named[] | null | undefined, key: SeatKey): string {
  return seats?.find((s) => s.key === key)?.short?.trim() || SEATS[key].short;
}

/**
 * The same for the role's brief: what this role is for, in the committee's words if they have
 * written any, and Jollimo's otherwise.
 *
 * Everything that shows a role's job to a person goes through here — the brief page, the roles
 * sheet and the invitation email — so writing one changes it everywhere, and clearing it puts
 * Jollimo's back.
 */
export function seatJob(seats: Named[] | null | undefined, key: SeatKey): string {
  return seats?.find((s) => s.key === key)?.brief?.trim() || SEATS[key].job;
}

/** Turn a role off and its steps, money and pickers go with it. See SEAT_MODES. */
export function isSeatOff(seats: Pick<Seat, "key" | "mode">[], key: SeatKey): boolean {
  return seats.find((s) => s.key === key)?.mode === "off";
}
