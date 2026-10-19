import type { TripPack } from "./planner/types";

// The committee, as the product understands it.
//
// A committee is NOT the areas of work. `pack.roles` is who to ask about the fire, the money, the drinks —
// one person per area, and it exists so nobody has to guess who is on what. A committee is the body that
// runs the thing: five officers, a chair who calls the meeting, a treasurer who reports the money, and the
// people coopted because they can do something nobody on the committee can.
//
// Both are true at once on a fundraiser, which is why they are separate lists rather than one clever one.
//
// THE OFFICES ARE FIXED, in the order a committee reads out, because a body with a different vocabulary on
// every event is a body nobody can compare across events. A seat with nobody on it is an empty string and
// reads as a gap — the same rule the work areas follow, and the same reason: an unhidden gap is the thing
// that gets filled.

export interface CommitteeOffice {
  key: string;
  label: string;
  /** The participant on this seat, or "" for nobody. */
  personId: string;
}

export interface Coopted {
  id: string;
  name: string;
  /** What they were brought in for: "sound and lighting", "design", "the licence". */
  skill: string;
}

export interface Committee {
  offices: CommitteeOffice[];
  coopted: Coopted[];
}

/**
 * The five offices, in order.
 *
 * Fixed rather than configurable, deliberately: a fundraising committee's officers are what a constitution
 * says they are, and offering a picker would produce five events with five vocabularies and no way to tell
 * whether "Marketing" and "Marketing & advertising" are the same job. A committee that needs a sixth office
 * needs a conversation, not a text field.
 */
export const OFFICES: { key: string; label: string }[] = [
  { key: "chairman", label: "Chairman" },
  { key: "secretary", label: "Secretary" },
  { key: "communications", label: "Communications" },
  { key: "marketing", label: "Marketing & advertising" },
  { key: "treasurer", label: "Treasurer" },
];

/**
 * The committee as a pack holds it, with every office present.
 *
 * A pack written before an office existed is not missing a committee, it is missing a seat: this fills the
 * five from OFFICES and keeps whatever the pack already said. Junk is ignored rather than repaired — a
 * personId that no longer names anybody is still the pack's answer, and reads as a name that is not on the
 * roster any more, which is what it is.
 */
export function committeeOf(pack: Pick<TripPack, "committee">): Committee {
  const held = new Map((pack.committee?.offices ?? []).map((office) => [office.key, office.personId]));

  return {
    offices: OFFICES.map((office) => ({
      key: office.key,
      label: office.label,
      personId: String(held.get(office.key) ?? ""),
    })),
    coopted: (pack.committee?.coopted ?? []).filter((one) => one && one.id && one.name),
  };
}

/** The committee with one seat filled, emptied, or changed. An unknown office changes nothing. */
export function withOffice(committee: Committee, key: string, personId: string | null): Committee {
  const wanted = String(personId ?? "").trim();
  if (!OFFICES.some((office) => office.key === key)) return committee;

  // ONE PERSON, ONE OFFICE. A committee where the treasurer is also the chairman is a committee of one
  // person wearing two hats, which is the failure mode of every small committee — so taking a seat empties
  // that person's other seat rather than recording both.
  const offices = committee.offices.map((office) => {
    if (office.key === key) return { ...office, personId: wanted };
    if (wanted && office.personId === wanted) return { ...office, personId: "" };
    return office;
  });

  return { ...committee, offices };
}

/** Somebody coopted for a skill. No office, no vote, and a name is required. */
export function withCoopted(committee: Committee, input: { id: string; name: string; skill: string }): Committee {
  const name = input.name.trim().slice(0, 80);
  if (!name) return committee;

  const skill = input.skill.trim().slice(0, 80);
  return {
    ...committee,
    coopted: [...committee.coopted, { id: input.id, name, skill }],
  };
}

/** Taking a coopted member off. By id, because two people can share a name. */
export function withoutCoopted(committee: Committee, id: string): Committee {
  return { ...committee, coopted: committee.coopted.filter((one) => one.id !== id) };
}

/** The office one person holds, or null. For saying "Sue is also the secretary" somewhere. */
export function officeOf(committee: Committee, personId: string): CommitteeOffice | null {
  return committee.offices.find((office) => office.personId === personId) ?? null;
}

/** How many seats are filled, out of the five. The number a committee is judged on before its first meeting. */
export function seatsFilled(committee: Committee): number {
  return committee.offices.filter((office) => office.personId).length;
}
