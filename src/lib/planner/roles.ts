import type { TripPack } from "./types";

// Roles: who is answerable for an area of the event, for the whole of it.
//
// A role is ONE PERSON and ONE AREA — Sue carries the money, Pete runs the fire — and it sits ABOVE
// the blocks rather than beside them. The engine already had block owners ("one person, because two
// owners is a meeting rather than a holiday"), and a role is a different question: an owner has a
// pair of hands on one thing, a role is who to ask about a whole area, and the blocks in that area
// have their own owners, who may be somebody else. Nothing here is a committee: there are no
// meetings, no terms and no paperwork in this file.
//
// THE LIST IS FIXED AND IT IS THE WHOLE VOCABULARY, because a free-text box for "who is doing what"
// is a box nobody fills in twice the same way, and then nothing can be reported: a gap cannot be
// counted, and no page can say "you're on Drinks". The escape hatch below it exists because real
// families really do have a Chief of the tongs, and the fixed list is offered first.
//
// A role is a STRING, WHICH IS THE ACTUAL ROLE SOMEBODY IS ON, and free text is the same field with
// words nobody chose for them. That is deliberate: it means one lookup, one form and one place a gap
// can be found, rather than a fixed half and a custom half that every page would have to read twice.
//
// A GAP IS THE POINT. Every role the app knows about is drawn whether or not anybody is on it —
// "Nobody looking after it yet" is the same idiom the board uses for an unowned block — because the
// roles nobody has taken are the ones that go wrong.

/**
 * The roles a family actually hands out, in the order a reader wants them.
 *
 * Exactly these labels and no synonyms: "Money" and not "Treasurer", "Clearing up" and not "Packing
 * away", "The kids" and not "Childcare". A second word for one of these would be a second list. The
 * order is the order of the day's worry — who is hosting, then the money and the invitations, then
 * everything that has to be bought, done or driven.
 */
export const ROLE_LABELS = [
  "Host",
  "Money",
  "Invites",
  "Food",
  "The fire",
  "Drinks",
  "Setup",
  "Who eats what",
  "The kids",
  "Lifts",
  "The weather",
  "Clearing up",
  "Photos",
] as const;

export type RoleLabel = (typeof ROLE_LABELS)[number];

/** True for one of the labels above. Free text is allowed everywhere else; this is only the list. */
export function isRoleLabel(value: unknown): value is RoleLabel {
  return (ROLE_LABELS as readonly string[]).includes(String(value ?? ""));
}

/** The roles as stored. A pack written before roles existed has none, which is not the same as empty. */
export function rolesOf(pack: TripPack): Record<string, string> {
  const roles = pack.roles;
  if (!roles || typeof roles !== "object" || Array.isArray(roles)) return {};
  // Read defensively, the way the undo point is: a jsonb column holds whatever is in it, and a value
  // that is not a string is not a role anybody holds. An EMPTY value is kept, because that is how a
  // seed writes down an area with nobody on it, and it reads as the gap it is.
  const out: Record<string, string> = {};
  for (const [role, id] of Object.entries(roles)) {
    if (typeof id === "string") out[String(role).trim()] = id;
  }
  return out;
}

/** True for an entry that is an area with somebody actually on it. A gap is an entry with nobody. */
const isHeld = (entry: [string, string]): boolean => Boolean(entry[0].trim() && entry[1].trim());

/** Who holds one role, or null when nobody does. The role is the text, not an id. */
export function holderOf(pack: TripPack, role: string): string | null {
  const held = rolesOf(pack)[String(role).trim()];
  return held?.trim() ? held : null;
}

/**
 * What one person is on, as the actual names of the roles.
 *
 * Empty for somebody with none, which is not a fault: most people on an event are on nothing.
 */
export function rolesHeldBy(pack: TripPack, participantId: string): string[] {
  return Object.entries(rolesOf(pack))
    .filter(isHeld)
    .filter(([, id]) => id === participantId)
    .map(([role]) => role);
}

/** A person, as whatever is showing a role needs to call them. */
export interface RoleHolder {
  /** The role's own text: one of ROLE_LABELS, or somebody's own words. */
  role: string;
  /** The person on it, or null when nobody is — a gap the page says out loud. */
  person: { id: string; name: string } | null;
  /** True for a role from the fixed list, false for something somebody wrote themselves. */
  fixed: boolean;
}

/**
 * Every role, in order, with whoever is on it.
 *
 * THE FIXED LIST COMES FIRST AND IS COMPLETE, which is the whole reason this is a function rather
 * than a pass over what is stored: a role nobody holds is the thing a host most needs to see, and a
 * list built from the stored roles would silently leave out the eleven nobody has taken. The
 * extras — the escape hatch — follow in the order they were written, because there is no other
 * order to put somebody's own words in.
 *
 * A role pointing at somebody who is not on the roster is drawn as a gap as well as being refused by
 * validate.ts: the page says "nobody" rather than a name the roster does not have.
 */
export function roleList(pack: TripPack, roster: readonly { id: string; name: string }[]): RoleHolder[] {
  const roles = rolesOf(pack);
  const names = new Map(roster.map((person) => [person.id, person.name]));

  const one = (role: string, fixed: boolean): RoleHolder => {
    const id = roles[role];
    const name = id?.trim() ? names.get(id) : undefined;
    return { role, person: id && name !== undefined ? { id, name } : null, fixed };
  };

  const fixed = ROLE_LABELS.map((role) => one(role, true));
  const extras = Object.entries(roles)
    .filter(([role]) => isHeld([role, roles[role]]))
    .map(([role]) => role)
    .filter((role) => !isRoleLabel(role))
    .map((role) => one(role, false));

  return [...fixed, ...extras];
}

/**
 * The roles nobody is on.
 *
 * Fixed list only, and deliberately: something somebody wrote themselves and then took the name off
 * is not a gap in the plan, it is a line they cleared. A gap is one of the thirteen the app knows
 * an event needs.
 */
export function roleGaps(pack: TripPack, roster: readonly { id: string; name: string }[]): string[] {
  return roleList(pack, roster)
    .filter((held) => held.fixed && !held.person)
    .map((held) => held.role);
}

/**
 * One role, given to one person, keeping the roles they already had.
 *
 * A person may hold several — the same person often does carry the money and the invitations — and
 * taking a role from somebody else is the ordinary case rather than an error: there is one person
 * per role, and the last name written is the one who has it. A blank role and a blank person are
 * both nothing to write, and say so by returning the pack they were given.
 */
export function withRole(pack: TripPack, role: string, participantId: string): TripPack {
  const named = role.trim().slice(0, 60);
  const id = participantId.trim();
  if (!named || !id) return pack;

  return { ...pack, roles: { ...rolesOf(pack), [named]: id } };
}

/** A role, given up. Nothing else refers to it: it was a name against an area, not a cost. */
export function withoutRole(pack: TripPack, role: string): TripPack {
  const wanted = role.trim();
  const roles = { ...rolesOf(pack) };
  delete roles[wanted];
  return { ...pack, roles };
}

/**
 * The roles that still have somebody on them, as the map to write back.
 *
 * This is the cleanup a roster change makes: `keep` is the ids the roster still has, a role pointing
 * at anybody else goes back to being a gap, and a gap is left exactly as it was. It answers with the
 * one field rather than with a pack because that is what its two callers change — the map is what a
 * roster write replaces, and handing back a whole pack would invite a caller to take more from it
 * than the field it asked for. Written here rather than at either call site because it is a rule
 * about roles — the same rule validate.ts refuses a plan for breaking — and because putting somebody
 * on an area and taking them off the roster are the two halves of one invariant.
 */
export function pruneRoles(pack: TripPack, keep: Iterable<string>): Record<string, string> {
  const held = new Set(keep);
  return Object.fromEntries(
    Object.entries(rolesOf(pack)).filter(([role, id]) => !isHeld([role, id]) || held.has(id)),
  );
}

/**
 * The roles a form gives back.
 *
 * The roster's own form carries a TICK PER AREA for each person, named by that person's id — a role
 * belongs to a person, and a person can hold several, so the control has to sit on their row. A
 * picker was tried first and cannot work: one select can only show one of the thirteen, so somebody
 * on two areas would come back with the one the picker chose and the other would be dropped by the
 * save that was meant to keep it.
 *
 *   a tick          one of the thirteen that person is on
 *   the box         ONE area in somebody's own words, for what the thirteen cannot say
 *   neither         nobody on that area, which is how an area is given up
 *
 * THE BOX IS THE AREA OF LAST RESORT, not a second slot: it is read only when nothing is ticked, so
 * one row cannot answer "The fire" and "Chief of the tongs" at once and there is no rule about which
 * of the two the plan meant. That is a deliberate ceiling rather than an oversight — two areas of
 * your own is two rows' worth of wanting — and the page says so in words rather than quietly dropping
 * the second one.
 *
 * IT IS READ AGAINST THE PEOPLE THE SAME SUBMIT LEFT ON THE ROSTER, which is the subtle half and the
 * one that matters: a row somebody pressed Remove on posts its boxes AND its ticks — a submit cannot
 * hide the rest of its own form — so a parse that read every field on the page would put an area back
 * onto the person that very press had just taken off. The people come from rosterFromForm(), which is
 * the roster the write is actually saving.
 *
 * AND IT IS READ AGAINST WHAT THE PLAN ALREADY HELD, because a row's fields are not independent: the
 * area somebody is already on comes back ticked on their row, so the page posts "Sue has Drinks" and
 * "Tom has Drinks" in the same breath the moment Tom is given it — Sue's tick is the plan's own state
 * coming back, and Tom's is the press. The rule is therefore that THE ROW THAT CHANGED WINS: an area
 * goes to the claimant whose row says something the plan did not already say, which is the only
 * reading under which giving an area to somebody takes it off whoever had it. A row that says exactly
 * what the plan says is kept as it is, and only when no row changed does the first claimant hold it —
 * a state two rows cannot reach by pressing anything.
 */
export function rolesFromForm(
  formData: FormData,
  people: readonly { id: string }[],
  held: Record<string, string> = {},
): Record<string, string> {
  /** Who this form says is on each area, in the order the rows were read. */
  const claims = new Map<string, string[]>();
  const claimed = (role: string, id: string) => claims.set(role, [...(claims.get(role) ?? []), id]);

  for (const person of people) {
    const id = person.id;
    if (!id) continue;

    const ticked = formData
      .getAll(`role-${id}`)
      .map((role) => String(role).trim())
      .filter(Boolean);
    const custom = String(formData.get(`roleOther-${id}`) ?? "").trim().slice(0, 60);

    for (const role of ticked.length ? ticked : custom ? [custom] : []) claimed(role, id);
  }

  const roles: Record<string, string> = {};
  for (const [role, ids] of claims) {
    const before = held[role];
    const same = (id: string) => id === before;
    // NOBODY IS ON IT: the first row that says somebody is.
    if (!ids.some(same)) {
      roles[role] = ids[0];
      continue;
    }
    // THE PERSON WHO HAD IT STILL HAS IT, unless exactly one other row has asked for it — which is
    // the press that moves an area from one person to another. Their own tick is the plan's state
    // coming back with the form, so it cannot be read as a grab; a new row's tick can.
    const newcomers = ids.filter((id) => !same(id));
    roles[role] = newcomers.length === 1 ? newcomers[0] : before;
  }

  return roles;
}

/**
 * The roles a brand new event opens with: all of them, and nobody on any of them.
 *
 * This is what a seed can honestly say about who is doing what — it knows the areas an event of this
 * shape has and it does not know a single name — so it writes down the areas and leaves every one of
 * them a gap. Used by the BBQ's template, and useful to any type that wants its roles in front of
 * somebody on the first page rather than discovered later.
 */
export function emptyRoles(): Record<string, string> {
  return Object.fromEntries(ROLE_LABELS.map((role) => [role, ""]));
}
