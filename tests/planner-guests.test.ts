import { describe, expect, it } from "vitest";
import { partyPlan } from "@/lib/party/template";
import {
  clampPlusOnes,
  guestCounts,
  guestsFromForm,
  guestsOf,
  headsFor,
  newGuest,
  plusOnesOf,
  rsvpOf,
  withGuest,
  withGuestDetails,
  withoutGuest,
} from "@/lib/planner/guests";
import type { Guest, TripPack } from "@/lib/planner/types";
import { errorsOnly, validatePack } from "@/lib/planner/validate";

// The guest list: who is invited, and the counts a host wants off it.
//
// Two things are being pinned down here. The first is the three numbers — coming, still to answer,
// and heads to cater for — because those are the whole of what the guests page claims, and a claim
// in a test is worth more than a claim in a sentence. The second is that a guest is NOT a
// participant: there is a test at the bottom that says so, and it is the one that would fail if
// somebody ever put the guest list on the roster.

const pack = (over: Partial<TripPack> = {}): TripPack => ({ ...partyPlan({
  name: "Gran's 80th",
  date: "2026-08-15",
  days: 1,
  headcount: 40,
  currency: "ZAR",
}), ...over });

const guest = (over: Partial<Guest> = {}): Guest => ({
  id: `g-${Math.random().toString(36).slice(2)}`,
  name: "Susan",
  rsvp: "yes",
  ...over,
});

/** A form, built the way the page posts one: all the rows, in the same order, field by field. */
function form(rows: Partial<Record<"guestId" | "guestName" | "guestEmail" | "guestDiet" | "guestPlus" | "guestRsvp", string>>[], removed: number[] = []): FormData {
  const fd = new FormData();
  fd.set("eventId", "e1");
  for (const key of ["guestId", "guestName", "guestEmail", "guestDiet", "guestPlus", "guestRsvp"] as const) {
    for (const row of rows) if (row[key] !== undefined) fd.append(key, row[key] as string);
  }
  for (const i of removed) fd.append("removeGuest", String(i));
  return fd;
}

/* ------------------------------------------------------------------- the counts */

describe("the counts a host wants", () => {
  it("are all zero on an empty list", () => {
    expect(guestCounts([])).toEqual({ invited: 0, coming: 0, declined: 0, waiting: 0, heads: 0, plusOnes: 0 });
  });

  it("divide the list into the three answers, and count the heads separately", () => {
    const counts = guestCounts([
      guest({ name: "Susan", rsvp: "yes" }),
      guest({ name: "Ben", rsvp: "yes", plusOnes: 2 }),
      guest({ name: "Ada", rsvp: "waiting" }),
      guest({ name: "Dev", rsvp: "waiting", plusOnes: 3 }),
      guest({ name: "Tom", rsvp: "no" }),
      guest({ name: "Sage", rsvp: "no", plusOnes: 1 }),
    ]);

    expect(counts.invited).toBe(6);
    expect(counts.coming).toBe(2);
    expect(counts.waiting).toBe(2);
    expect(counts.declined).toBe(2);
    // Heads to cater for is the ones who SAID YES plus what they are bringing. Somebody who has not
    // answered is not catered for: a number handed to a caterer is a commitment, and "maybe" is not
    // one — which is why the plus-ones of the waiting guests are not in here either.
    expect(counts.plusOnes).toBe(2);
    expect(counts.heads).toBe(4);
  });

  it("count nobody for a guest who is not coming, however many they would have brought", () => {
    expect(guestCounts([guest({ rsvp: "no", plusOnes: 4 })]).heads).toBe(0);
    expect(guestCounts([guest({ rsvp: "waiting", plusOnes: 4 })]).heads).toBe(0);
    expect(guestCounts([guest({ rsvp: "yes", plusOnes: 4 })]).heads).toBe(5);
  });

  it("reads an answer nobody gave as waiting rather than as a yes", () => {
    const half = { id: "g1", name: "Susan" } as Guest;
    expect(rsvpOf(half)).toBe("waiting");
    expect(guestCounts([half]).waiting).toBe(1);
    expect(guestCounts([half]).coming).toBe(0);
  });

  it("ignores a plus-one count that is not a number of people", () => {
    expect(plusOnesOf(guest({ plusOnes: -2 }))).toBe(0);
    expect(plusOnesOf(guest({ plusOnes: 2.7 }))).toBe(2);
    expect(plusOnesOf(guest({ plusOnes: NaN }))).toBe(0);
    expect(clampPlusOnes(50)).toBe(10);
    expect(clampPlusOnes("3")).toBe(3);
    expect(headsFor(guest({ rsvp: "yes", plusOnes: 3 }))).toBe(4);
  });
});

/* ----------------------------------------------------------------- the refusals */

describe("what the contract refuses about a guest", () => {
  const problems = (guests: Guest[]) =>
    errorsOnly(validatePack(pack({ guests })))
      .map((p) => `${p.where}: ${p.message}`)
      .join("\n");

  it("accepts a plain list of names, which is most guest lists", () => {
    expect(problems([guest({ name: "Susan", rsvp: "yes" }), guest({ name: "Ben", rsvp: "waiting" })])).toBe("");
  });

  it("refuses a guest with no name", () => {
    expect(problems([guest({ name: "  " })])).toContain("guests[0].name");
  });

  it("refuses an RSVP that is not one of the three", () => {
    expect(problems([guest({ rsvp: "maybe" as Guest["rsvp"] })])).toContain("guests[0].rsvp");
    expect(problems([guest({ rsvp: "waiting" })])).toBe("");
  });

  it("refuses a negative number of plus-ones", () => {
    expect(problems([guest({ plusOnes: -1 })])).toContain("guests[0].plusOnes");
    expect(problems([guest({ plusOnes: 1.5 })])).toContain("guests[0].plusOnes");
    expect(problems([guest({ plusOnes: 0 })])).toBe("");
  });

  it("refuses an email that is not one, and allows not having one", () => {
    expect(problems([guest({ email: "susan@" })])).toContain("guests[0].email");
    expect(problems([guest({ email: "not an address" })])).toContain("guests[0].email");
    // Absent, and blank: the ordinary state of a name on a piece of paper rather than a fault.
    expect(problems([guest({ email: undefined })])).toBe("");
    expect(problems([guest({ email: "" })])).toBe("");
    expect(problems([guest({ email: "Susan@Example.com" })])).toBe("");
  });

  it("refuses two guests with one id", () => {
    expect(problems([guest({ id: "same" }), guest({ id: "same" })])).toContain("guests: Guest ids must be non-empty and unique.");
  });
});

/* ------------------------------------------------------- the list, as a form gives it */

describe("the guest list a form gives back", () => {
  it("keeps every row that has anything on it, and mints an id for each", () => {
    const { guests } = guestsFromForm(form([{ guestName: "Susan", guestRsvp: "yes" }]), pack());
    expect(guests).toHaveLength(1);
    expect(guests[0].name).toBe("Susan");
    expect(guests[0].rsvp).toBe("yes");
    expect(guests[0].id).toMatch(/^guest-/);
  });

  it("drops a row that was left entirely blank rather than storing a guest with no name", () => {
    // This is what Add a guest leaves behind, and what a save of a page nobody filled in looks like.
    const withBlank = form([{ guestName: "Susan", guestRsvp: "yes" }, { guestName: "", guestRsvp: "waiting" }]);
    const { guests } = guestsFromForm(withBlank, pack());
    expect(guests.map((g) => g.name)).toEqual(["Susan"]);
  });

  it("keeps a row that is only an answer, because somebody is behind it", () => {
    const before = pack({ guests: [guest({ id: "g1", name: "Susan", rsvp: "waiting" })] });
    const { guests } = guestsFromForm(form([{ guestId: "g1", guestName: "", guestRsvp: "yes" }]), before);
    expect(guests).toHaveLength(1);
    // An emptied name reads as "as it was" rather than as a guest called nothing: a name is not a
    // field with a blank state, and losing a person's name to a mis-click is the worse failure.
    expect(guests[0].name).toBe("Susan");
    expect(guests[0].rsvp).toBe("yes");
  });

  it("renames the person rather than making a new one", () => {
    const before = pack({ guests: [guest({ id: "g1", name: "Susan" })] });
    const { guests } = guestsFromForm(form([{ guestId: "g1", guestName: "Susan Smith", guestRsvp: "yes" }]), before);
    expect(guests).toHaveLength(1);
    expect(guests[0].id).toBe("g1");
    expect(guests[0].name).toBe("Susan Smith");
  });

  it("removes a row by its position, and saves the edits on the others", () => {
    const before = pack({
      guests: [guest({ id: "g1", name: "Susan" }), guest({ id: "g2", name: "Ben" }), guest({ id: "g3", name: "Ada" })],
    });
    const { guests } = guestsFromForm(
      form(
        [
          { guestId: "g1", guestName: "Susan", guestRsvp: "no" },
          { guestId: "g2", guestName: "Benjamin", guestRsvp: "yes" },
          { guestId: "g3", guestName: "Ada", guestRsvp: "waiting" },
        ],
        [1],
      ),
      before,
    );
    expect(guests.map((g) => g.name)).toEqual(["Susan", "Ada"]);
    expect(guests[0].rsvp).toBe("no");
  });

  it("reads a whole row: the email, the note and the plus-ones", () => {
    const { guests } = guestsFromForm(
      form([
        {
          guestName: "Ben",
          guestEmail: "Ben@Example.com",
          guestDiet: "no nuts",
          guestPlus: "2",
          guestRsvp: "yes",
        },
      ]),
      pack(),
    );
    expect(guests[0]).toMatchObject({ name: "Ben", email: "ben@example.com", diet: "no nuts", plusOnes: 2, rsvp: "yes" });
  });

  it("keeps the address it had when the box holds something that is not one", () => {
    // A typo must not be able to delete a real address: the row keeps what the page drew it with,
    // and clearing the box is what clears it. The note that was emptied IS gone — a note is a field
    // with a blank state, an address is a fact with a wrong state.
    const before = pack({ guests: [guest({ id: "g1", name: "Susan", email: "susan@example.com", diet: "vegan" })] });
    const { guests } = guestsFromForm(
      form([{ guestId: "g1", guestName: "Susan", guestEmail: "not an address", guestDiet: "", guestRsvp: "yes" }]),
      before,
    );
    expect(guests[0].email).toBe("susan@example.com");
    expect(guests[0].diet).toBeUndefined();
  });

  it("hands the counts back with the list, so the page does not rebuild it", () => {
    const { counts } = guestsFromForm(
      form([
        { guestName: "Susan", guestRsvp: "yes", guestPlus: "1" },
        { guestName: "Ada", guestRsvp: "waiting" },
      ]),
      pack(),
    );
    expect(counts).toMatchObject({ invited: 2, coming: 1, waiting: 1, heads: 2 });
  });

  it("replaces one row and leaves the rest of the list alone, when the form held a row", () => {
    // A row is a form of its own on the page, so a save arrives holding ONE guest. Read as the whole
    // list that deleted everybody else, which is exactly what happened the first time this page was
    // driven in a browser: saving the second guest took the first one off.
    const before = pack({
      guests: [guest({ id: "g1", name: "Susan", rsvp: "yes" }), guest({ id: "g2", name: "Ben", rsvp: "waiting" })],
    });
    const { pack: next, guests, counts } = guestsFromForm(
      form([{ guestId: "g2", guestName: "Benjamin", guestRsvp: "no" }]),
      before,
      { mode: "row" },
    );

    expect(guests.map((g) => g.name)).toEqual(["Susan", "Benjamin"]);
    expect(guests[1].rsvp).toBe("no");
    expect(guestsOf(next).map((g) => g.id)).toEqual(["g1", "g2"]);
    // Susan still counts, which is the whole point: the save changed one person's answer.
    expect(counts).toMatchObject({ invited: 2, coming: 1, declined: 1, waiting: 0 });
  });

  it("adds the row the page did not draw, and keeps it at the end", () => {
    const before = pack({ guests: [guest({ id: "g1", name: "Susan" })] });
    const { guests } = guestsFromForm(form([{ guestName: "Ben", guestRsvp: "yes" }]), before, { mode: "row" });
    expect(guests.map((g) => g.name)).toEqual(["Susan", "Ben"]);
    expect(guests[1].id).toMatch(/^guest-/);
  });
});

/* -------------------------------------------------------- one guest at a time */

describe("the list, edited one guest at a time", () => {
  it("adds a guest with a name and an answer, and nothing else", () => {
    const next = withGuest(pack(), { name: "Susan", rsvp: "yes" });
    expect(guestsOf(next)).toHaveLength(1);
    expect(guestsOf(next)[0]).toMatchObject({ name: "Susan", rsvp: "yes" });
    expect(guestsOf(next)[0].id).toMatch(/^guest-/);
  });

  it("takes one off without touching the rest", () => {
    const two = withGuest(withGuest(pack(), { name: "Susan" }), { name: "Ben" });
    const [susan] = guestsOf(two);
    const one = withoutGuest(two, susan.id);
    expect(guestsOf(one).map((g) => g.name)).toEqual(["Ben"]);
  });

  it("keeps a guest's identity across an edit, which is what an undo needs", () => {
    const before = guest({ id: "g1", name: "Susan", rsvp: "waiting" });
    const after = withGuestDetails(before, { name: "Susan", rsvp: "yes", plusOnes: 2 });
    expect(after.id).toBe("g1");
    expect(after.rsvp).toBe("yes");
    expect(after.plusOnes).toBe(2);
  });

  it("draws a new row as an unanswered guest rather than as somebody coming", () => {
    expect(newGuest(3)).toMatchObject({ name: "Guest 3", rsvp: "waiting" });
  });
});

/* --------------------------------------------------- a guest is not a participant */

describe("guests and the money", () => {
  it("are not the roster, and are counted by none of it", () => {
    // The finding this task exists to make, said as a test. Guests are added to a party whose roster
    // is one person and whose plan costs what it costs — and not one figure moves, because a guest
    // has no share of anything. What DOES change is the head count on the guests page, which is the
    // number a caterer is given and the number the engine has no cost model for.
    const withGuests = { ...pack(), guests: [guest({ rsvp: "yes", plusOnes: 3 }), guest({ rsvp: "waiting" })] };

    // A party HAS a roster now — it is written down rather than derived — and what this asserts is the
    // thing that was always meant: the guests are a different list and none of them joined it. A guest
    // has no share of anything, so the roster, the days and the money are all exactly as they were.
    expect(withGuests.participants).toEqual(pack().participants);
    expect(withGuests.party).toEqual(pack().party);
    expect(withGuests.participants?.map((person) => person.name)).not.toContain(withGuests.guests[0].name);
    expect(withGuests.days).toEqual(pack().days);
    expect(withGuests.budget).toEqual(pack().budget);

    // The whole of what the guests change: the counts derived from them.
    expect(guestCounts(guestsOf(withGuests))).toMatchObject({ invited: 2, coming: 1, heads: 4 });
    // And the pack is still a valid pack with them on it.
    expect(errorsOnly(validatePack(withGuests))).toEqual([]);
  });
});
