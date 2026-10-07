import { SEATS, isCoreSeat } from "@/lib/knowledge/seats";
import type { SeatDescription } from "@/lib/knowledge/types";
import { SEAT_KEYS, type CoreSeatKey, type EventTypeKey, type Seat, type SeatKey } from "@/lib/types";
import { fillPeople } from "@/lib/words";

// What a role is called on one event.
//
// Jollimo names the ten roles, and an organiser can rename any of them: one person's Treasurer is
// another's Money person, and a braai has no Programme. The rename lives on that event's own seat
// row, and everything that shows a role to a person goes through here — so renaming it changes it
// everywhere, rather than on the one page that remembered to look.
//
// A role the committee made up has nothing of Jollimo's to fall back on, unless it is standing in for
// one of the ten: a seat called Daniel can be the money job, and then its one-liner, its brief and
// its jobs come from the treasurer. Nothing about the name changes — the committee's words win
// everywhere they have written any.

// Loosely typed on purpose: some callers pass the whole seat row, others pass just the key from a
// component that was handed a trimmed-down list.
type Named = { key: SeatKey; name?: string | null; short?: string | null; brief?: string | null; basedOn?: CoreSeatKey | null };

/** What a role of the committee's own is called when they have cleared its name. Never shown for one
 *  of Jollimo's ten, which always have a name of their own to fall back on. */
const UNNAMED = "Own role";

function row(seats: Named[] | null | undefined, key: SeatKey): Named | undefined {
  return seats?.find((s) => s.key === key);
}

function custom(seats: Named[] | null | undefined, key: SeatKey): string | null {
  return row(seats, key)?.name?.trim() || null;
}

/** The one of Jollimo's ten a role is standing in for, if it is one this code knows. */
function standsInFor(seats: Named[] | null | undefined, key: SeatKey): SeatDescription | null {
  const based = row(seats, key)?.basedOn;
  return based && isCoreSeat(based) ? SEATS[based] : null;
}

/** The role's name on this event: what the organiser called it, or Jollimo's name for it. */
export function seatLabel(seats: Named[] | null | undefined, key: SeatKey): string {
  const mine = custom(seats, key);
  if (mine) return mine;
  return isCoreSeat(key) ? SEATS[key].name : UNNAMED;
}

/**
 * The same, for the middle of a sentence — "you are still holding Safety yourself".
 *
 * A name the organiser typed keeps its own capitalisation, because they may have written something
 * that should not be flattened ("Treasurer & CRM"). Only Jollimo's own names are lowercased, which
 * is what those sentences have always done.
 */
export function seatLabelLower(seats: Named[] | null | undefined, key: SeatKey): string {
  const mine = custom(seats, key);
  if (mine) return mine;
  return isCoreSeat(key) ? SEATS[key].name.toLowerCase() : UNNAMED.toLowerCase();
}

/**
 * The same for the one line under the role's name — "Runs the whole thing", "Food and drink".
 *
 * Written per event, because the same role is a different thing at a different do: at a retreat the ops
 * seat is driving the van, not setting up a venue. A role of the committee's own has the line of the
 * job it stands in for, or none at all if it stands in for nothing.
 */
export function seatShort(seats: Named[] | null | undefined, key: SeatKey, type?: EventTypeKey): string {
  const mine = row(seats, key)?.short?.trim();
  if (mine) return mine;
  const standing = standsInFor(seats, key);
  const text = standing ? standing.short : isCoreSeat(key) ? SEATS[key].short : "";
  return !type ? text : fillPeople(text, type);
}

/**
 * The same for the role's brief: what this role is for, in the committee's words if they have
 * written any, and Jollimo's otherwise.
 *
 * Everything that shows a role's job to a person goes through here — the brief page, the roles
 * sheet and the invitation email — so writing one changes it everywhere, and clearing it puts
 * Jollimo's back. A role that stands in for one of the ten gets that job's brief, which is the whole
 * point of saying what it stands in for; a role that stands in for nothing has an empty string here,
 * meaning "nothing written yet", and the pages say that rather than showing a blank.
 */
export function seatJob(seats: Named[] | null | undefined, key: SeatKey, type?: EventTypeKey): string {
  const mine = row(seats, key)?.brief?.trim();
  const text = mine
    ? mine
    : (() => {
        const standing = standsInFor(seats, key);
        if (standing) return standing.job;
        return isCoreSeat(key) ? SEATS[key].job : "";
      })();
  // The knowledge says "{people}" where a wedding means guests and a fun run means runners. Filled here
  // rather than stored, because the same event can be read by anybody and the word belongs to the
  // gathering. A role's own brief is the committee's own words, so it is left exactly as written.
  return mine || !type ? text : fillPeople(text, type);
}

/** Turn a role off and its steps, money and pickers go with it. See SEAT_MODES. */
export function isSeatOff(seats: Pick<Seat, "key" | "mode">[], key: SeatKey): boolean {
  return seats.find((s) => s.key === key)?.mode === "off";
}

/**
 * Where a role sits in the order roles are listed in.
 *
 * Jollimo's ten in the order they are written everywhere else, then anything the committee made up,
 * in the order it was added: the sheet and the pickers read the same way, and a new role appears at
 * the bottom where somebody who just made it will look for it.
 */
export function seatRank(key: SeatKey): number {
  const i = (SEAT_KEYS as readonly string[]).indexOf(key);
  return i < 0 ? SEAT_KEYS.length : i;
}
