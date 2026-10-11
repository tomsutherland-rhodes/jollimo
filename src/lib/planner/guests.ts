import { looksLikeEmail } from "@/lib/members";
import { isGuestRsvp, type Guest, type GuestRsvp, type TripPack } from "./types";

// The guest list: who is invited, what they said, and the counts a host actually wants.
//
// A guest is NOT a participant and this file must never become the place where that gets confused.
// Participants are who the money divides between — every shared cost is split across them. Guests
// are who was asked, each with an RSVP and possibly a plus-one, and they have no share of anything.
// The two lists are different lengths on purpose: forty guests, four people paying.
//
// So there is no arithmetic in here that money.ts would recognise. The counts below are counts of
// HEADS — people to cook for, people to chase for an answer — and none of them is a divisor. What
// follows from that is said out loud on the guests page and in the report rather than papered over
// with a per-head cost the engine cannot work out.

/** The guest list as stored. A pack written before guests existed has none, which is not the same as empty. */
export function guestsOf(pack: TripPack): Guest[] {
  return Array.isArray(pack.guests) ? pack.guests : [];
}

/**
 * What an RSVP says. An absent one is "waiting" — nobody has been asked yet, or nobody has said —
 * and reading that as a yes is how a caterer gets a number that was never anybody's answer.
 */
export function rsvpOf(guest: Guest): GuestRsvp {
  return isGuestRsvp(guest.rsvp) ? guest.rsvp : "waiting";
}

/** How many extra heads one guest brings. Anything that is not a positive whole number is none. */
export function plusOnesOf(guest: Guest): number {
  const n = Math.floor(Number(guest.plusOnes) || 0);
  return n > 0 ? n : 0;
}

/**
 * The counts, as numbers rather than as sentences.
 *
 * `heads` is the one that costs money and it is deliberately the narrowest of the three: the people
 * who have SAID YES, plus the plus-ones they are bringing. Somebody who has not answered is not
 * catered for — the number a host takes to a caterer is a commitment, and a "maybe" is not one.
 * `waiting` sits beside it so that the number nobody has answered for is visible rather than folded
 * into a total that would then be wrong in the other direction.
 *
 * Extracted from the page so it can be asserted: these three numbers are the whole of what the page
 * claims, and a claim in a test is worth more than a claim in a sentence.
 */
export interface GuestCounts {
  /** Everybody on the list, answered or not. */
  invited: number;
  /** Said yes. */
  coming: number;
  /** Said no. Counted, because "how many said no" is a question people ask. */
  declined: number;
  /** Has not answered. The number a host chases. */
  waiting: number;
  /** Coming, each plus however many they are bringing. What the caterer is told. */
  heads: number;
  /** The plus-ones of the people who are coming, on their own. */
  plusOnes: number;
}

export function guestCounts(guests: readonly Guest[]): GuestCounts {
  let invited = 0;
  let coming = 0;
  let declined = 0;
  let waiting = 0;
  let plusOnes = 0;

  for (const guest of guests) {
    invited += 1;
    const extra = plusOnesOf(guest);
    switch (rsvpOf(guest)) {
      case "yes":
        coming += 1;
        plusOnes += extra;
        break;
      case "no":
        declined += 1;
        break;
      default:
        waiting += 1;
    }
  }

  return { invited, coming, declined, waiting, heads: coming + plusOnes, plusOnes };
}

/** How many heads one guest accounts for: one if they are coming, plus whoever they are bringing. */
export function headsFor(guest: Guest): number {
  return rsvpOf(guest) === "yes" ? 1 + plusOnesOf(guest) : 0;
}

/**
 * A guest's identity.
 *
 * The same idiom as blocks and participants: minted where there is none, and kept for as long as the
 * person exists — so renaming somebody, or changing their answer, is the same guest rather than a
 * different one. Nothing in the money refers to it, which is exactly why it has to be stable
 * anyway: an undo and a re-render both address a guest by position, and position means nothing
 * without an id to be sure of.
 */
export function newGuestId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  return `guest-${uuid ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}

/** A guest with nothing on them yet: a name to type, and an answer nobody has given. */
export function newGuest(ordinal: number): Guest {
  return { id: newGuestId(), name: `Guest ${Math.max(1, Math.floor(ordinal) || 1)}`, rsvp: "waiting" };
}

/**
 * One guest, written down — the name they are, the answer they gave, and what the caterer needs.
 *
 * An email and a dietary note are kept only while they are worth keeping: an address that will not
 * parse is a typo rather than a decision, and a note that is only whitespace is nothing. The answer
 * is the one field with a default, because "waiting" is what an invitation nobody has answered is,
 * and it is the answer that cannot be wrong about somebody.
 */
export function withGuest(
  pack: TripPack,
  input: { name: string; email?: string; diet?: string; rsvp?: string; plusOnes?: number },
): TripPack {
  const name = input.name.trim().slice(0, 60);
  const email = (input.email ?? "").trim().toLowerCase();
  const diet = (input.diet ?? "").trim().slice(0, 80);

  return {
    ...pack,
    guests: [
      ...guestsOf(pack),
      {
        id: newGuestId(),
        name,
        rsvp: isGuestRsvp(input.rsvp) ? input.rsvp : "waiting",
        ...(email ? { email } : {}),
        ...(diet ? { diet } : {}),
        plusOnes: clampPlusOnes(input.plusOnes),
      },
    ],
  };
}

/** A guest, struck off. Nothing else refers to them: they were on no cost and in no set. */
export function withoutGuest(pack: TripPack, guestId: string): TripPack {
  return { ...pack, guests: guestsOf(pack).filter((guest) => guest.id !== guestId) };
}

/**
 * A whole answer about one guest, from a form.
 *
 * The only way a guest is ever edited, and the reason there is no per-field action anywhere: a row
 * on the page is one form, so what comes back is the whole row. Blank means "as it was" for the
 * fields where that is a real answer — an email somebody has not been given yet — and the three
 * fields a person can actually clear (the name, the note, the plus-ones) mean what they say.
 */
export function withGuestDetails(
  guest: Guest,
  input: { name: string; email?: string; diet?: string; rsvp?: string; plusOnes?: number },
): Guest {
  const name = input.name.trim().slice(0, 60);
  const email = (input.email ?? "").trim().toLowerCase();
  const diet = (input.diet ?? "").trim().slice(0, 80);

  const next: Guest = {
    ...guest,
    name: name || guest.name,
    // An answer the app does not recognise leaves the one that is there, rather than inventing one.
    rsvp: isGuestRsvp(input.rsvp) ? input.rsvp : rsvpOf(guest),
    plusOnes: clampPlusOnes(input.plusOnes),
  };

  // The two optional fields, each with its own three cases, said out loud rather than as a nested
  // conditional in a spread: an address that parses is written; an address that does not is IGNORED,
  // which leaves whatever the guest already had — a typo must not be able to delete a real address,
  // and the row keeps the one the page drew it with; and an empty box clears it.
  if (email) {
    if (looksLikeEmail(email)) next.email = email;
  } else {
    delete next.email;
  }

  if (diet) next.diet = diet;
  else delete next.diet;

  return next;
}

/** Plus-ones, held to something a person could mean. Ten extra heads on one invitation is the ceiling. */
export function clampPlusOnes(value: unknown): number {
  const n = Math.floor(Number(value) || 0);
  return Math.min(10, Math.max(0, n));
}

/**
 * The guest rows a form gives back, and what that comes to on the plan.
 *
 * Rows arrive by position, the way every other array in this app's forms does — one control per row,
 * in the order the page drew them. A row carries the id of the guest it is, so renaming somebody
 * changes their name rather than making them a new person.
 *
 * A ROW THAT WAS LEFT ENTIRELY BLANK IS DROPPED rather than stored, which is the same bargain the
 * day editor makes with an empty item: "Add a guest" is a question, not a guest, and a list that
 * filled up with unanswered questions would make the waiting count a lie. A row with a name on it is
 * kept — including a name and nothing else, because that is somebody to chase, which is the whole
 * point of a waiting count.
 *
 * WHAT A FORM HOLDS IS NOT ALWAYS THE WHOLE LIST, and which it is has to be said rather than guessed.
 * The page gives each guest a form of its own — because a hidden marker inside a list-wide form would
 * post with every submit that form makes, and because a submit button cannot name its own row when it
 * also carries a `formAction` — so a save arrives holding ONE guest. Treating those rows as the list
 * is how saving the second guest deleted the first. `mode`:
 *
 *   "list"  what the form held IS the list: guests not in it are gone.
 *   "row"   the form held some of the list: those guests are replaced by what arrived, and every
 *           other guest is left exactly as they were.
 *
 * `counts` is returned beside the pack because the page shows it on the way back and because the
 * caller should not have to rebuild the list to know how long it is.
 *
 * `ignoreRemovals` is for the actions that are not a removal. The `removeGuest` marker is how a
 * Remove button names its row, and it posts with whatever that row's form submits — so a save that
 * honoured it would take the guest off instead of writing them down.
 */
export function guestsFromForm(
  formData: FormData,
  pack: TripPack,
  opts: { mode?: "list" | "row"; ignoreRemovals?: boolean } = {},
): { pack: TripPack; guests: Guest[]; counts: GuestCounts } {
  const ids = formData.getAll("guestId").map(String);
  const names = formData.getAll("guestName").map(String);
  const emails = formData.getAll("guestEmail").map(String);
  const diets = formData.getAll("guestDiet").map(String);
  const plus = formData.getAll("guestPlus").map(String);
  const rsvps = formData.getAll("guestRsvp").map(String);
  const removed = opts.ignoreRemovals ? new Set<number>() : new Set(formData.getAll("removeGuest").map(Number));
  const list = guestsOf(pack);
  const known = new Map(list.map((guest) => [guest.id, guest]));

  const edited: Guest[] = [];
  // THE ROWS ARE THE NAME FIELDS, not the ids. Every row of the page posts a name box, and a row that
  // has just been added posts nothing else — so counting the ids would silently drop the last row of
  // every list, which is the row somebody is in the middle of typing into. An id, when there is one,
  // is what says the row is an edit of a guest rather than a new one.
  const rows = Math.max(ids.length, names.length);
  for (let i = 0; i < rows; i++) {
    if (removed.has(i)) continue;

    const id = ids[i] ?? "";
    const name = (names[i] ?? "").trim();
    const email = (emails[i] ?? "").trim();
    const diet = (diets[i] ?? "").trim();
    const rsvp = (rsvps[i] ?? "").trim();
    const plusText = (plus[i] ?? "").trim();

    const guest = id ? known.get(id) : undefined;
    const input = { name, email, diet, rsvp, plusOnes: Number(plusText) };
    // A row with an id is a guest somebody put there, whatever is typed on it.
    if (guest) {
      edited.push(withGuestDetails(guest, input));
      continue;
    }
    // No id, so nothing has ever been recorded about this row: it is a guest only if somebody typed
    // something into it. The answer is deliberately NOT part of that test — a select always posts
    // one, so "Add a guest" followed by a save would otherwise leave an unanswered question sitting
    // in the waiting count forever. A name is what makes a row a guest; an answer alone is not.
    if (!name && !email && !diet && !plusText) continue;

    // A row the page did not draw a guest for: somebody added since it was rendered, or a plan whose
    // ids did not survive the trip. Minted an id and kept — a name on a list is never thrown away.
    edited.push({
      id: newGuestId(),
      name: name.slice(0, 60),
      rsvp: isGuestRsvp(rsvp) ? rsvp : "waiting",
      ...(looksLikeEmail(email) ? { email: email.toLowerCase() } : {}),
      ...(diet ? { diet: diet.slice(0, 80) } : {}),
      plusOnes: clampPlusOnes(plusText),
    });
  }

  // The list the form described: what it held, with every guest it did not mention left where it was
  // — which matters only for a form that held a row rather than the list.
  const guests =
    opts.mode === "row"
      ? [...list.map((guest) => edited.find((row) => row.id === guest.id) ?? guest), ...edited.filter((row) => !known.has(row.id))]
      : edited;

  return { pack: { ...pack, guests }, guests, counts: guestCounts(guests) };
}
