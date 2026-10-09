import { normaliseEmail } from "@/lib/members";
import { scopedParticipantIds, type PartyScope } from "./money";
import type { ParticipantSet, TripPack, TripParticipant } from "./types";

/**
 * Membership is either live (the trip's whole current roster) or an explicit snapshot.
 * Keep this distinction in the data: an explicit list that happens to contain everyone today
 * must not silently grow when somebody joins tomorrow.
 */
export type SetMembership = { mode: "all" } | { mode: "selected"; participantIds: string[] };

/** Convert stored optional scope to its explicit semantic form. */
export function membershipOf(scope?: ParticipantSet): SetMembership {
  return scope ? selectedMembers(scope.participantIds) : allMembers();
}

/** Store only explicit selections; omitted storage is reserved for the live all-members set. */
export function storedScope(membership: SetMembership): ParticipantSet | undefined {
  return membership.mode === "all" ? undefined : { participantIds: unique(membership.participantIds) };
}

export function allMembers(): SetMembership {
  return { mode: "all" };
}

export function selectedMembers(participantIds: readonly string[]): SetMembership {
  return { mode: "selected", participantIds: unique(participantIds) };
}

/** Resolve a live or explicit set against the current roster, preserving roster order. */
export function resolveMembers(roster: readonly TripParticipant[], membership: SetMembership): TripParticipant[] {
  if (membership.mode === "all") return [...roster];
  const wanted = new Set(membership.participantIds);
  return roster.filter((person) => wanted.has(person.id));
}

/** Set operations return selected sets so their membership is explicit and stable. */
export function unionMembers(...sets: readonly string[][]): SetMembership {
  return selectedMembers(sets.flat());
}

export function intersectMembers(left: readonly string[], right: readonly string[]): SetMembership {
  const rightSet = new Set(right);
  return selectedMembers(left.filter((id) => rightSet.has(id)));
}

export function subtractMembers(left: readonly string[], right: readonly string[]): SetMembership {
  const rightSet = new Set(right);
  return selectedMembers(left.filter((id) => !rightSet.has(id)));
}

/**
 * Removing a roster member purges every explicit reference. Live "all" memberships need no edit:
 * they resolve from the new roster, so a removed member is absent everywhere immediately.
 * Empty groups/items are retained for review rather than silently deleting organizer-authored work.
 */
export function removeParticipant(pack: TripPack, participantId: string): TripPack {
  const roster = pack.participants ?? legacyRoster(pack);
  const participants = roster.filter((person) => person.id !== participantId);
  const pruneSet = (scope?: ParticipantSet): ParticipantSet | undefined =>
    scope ? { participantIds: scope.participantIds.filter((id) => id !== participantId) } : undefined;
  const pruneList = (ids?: string[]): string[] | undefined => ids?.filter((id) => id !== participantId);

  return {
    ...pack,
    participants,
    rosterModel: "sets-v1",
    party: { participantIds: participants.map((person) => person.id) },
    agreed: pack.agreed?.filter((id) => id !== participantId),
    agreedBy: pack.agreedBy
      ? Object.fromEntries(Object.entries(pack.agreedBy).filter(([id]) => id !== participantId))
      : undefined,
    groups: pack.groups?.map((group) => ({
      ...group,
      participantIds: group.participantIds.filter((id) => id !== participantId),
    })),
    budget: pack.budget?.flightsParticipants
      ? { ...pack.budget, flightsParticipants: pruneSet(pack.budget.flightsParticipants) }
      : pack.budget,
    days: pack.days.map((day) => ({
      ...day,
      lodging: day.lodging ? { ...day.lodging, participants: pruneSet(day.lodging.participants) } : undefined,
      items: day.items?.map((item) => ({
        ...item,
        participants: pruneSet(item.participants),
        // Whoever was looking after it is gone, so nothing is looking after it. Leaving their id on the
        // block would say a person who is not coming is still on the job — the same reason their
        // agreement goes with them.
        ...(item.owner === participantId ? { owner: undefined } : {}),
      })),
    })),
    packing: pack.packing?.map((category) => ({
      ...category,
      items: category.items.map((item) => ({
        ...item,
        ...(item.participants ? { participants: pruneList(item.participants) } : {}),
      })),
    })),
    bookings: pack.bookings?.map((booking) => ({
      ...booking,
      ...(booking.participants ? { participants: pruneList(booking.participants) } : {}),
    })),
    links: pack.links?.map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        ...(item.participants ? { participants: pruneList(item.participants) } : {}),
      })),
    })),
  };
}

/**
 * Add one or more participants without changing any explicit subsets. All-member scopes are live,
 * so they include the new roster members; explicit groups and plans remain exactly as chosen.
 */
export function addParticipants(pack: TripPack, additions: readonly TripParticipant[]): TripPack {
  const existing = pack.participants ?? legacyRoster(pack);
  const ids = new Set(existing.map((person) => person.id));
  const safeAdditions = additions.filter((person) => person.id && !ids.has(person.id));
  const participants = [...existing, ...safeAdditions.map((person) => ({ ...person }))];
  return {
    ...pack,
    participants,
    rosterModel: "sets-v1",
    party: { participantIds: participants.map((person) => person.id) },
    friends: Math.max(0, participants.length - (pack.you === 0 ? 0 : 1)),
  };
}

/** Canonical editable roster for a trip. Older packs get stable anonymous slots in memory. */
export function rosterFor(pack: TripPack): TripParticipant[] {
  return [...(pack.participants ?? legacyRoster(pack))];
}

/**
 * The scope a pack's money is divided in.
 *
 * One place decides it, so the itinerary and the budget page cannot cost the same trip for different
 * numbers of people. The roster comes from rosterFor(), which is also what the editor edits, so an id
 * written by the editor is an id the arithmetic recognises. `party` narrows the roster to those
 * actually travelling; a pack that has never named one is costed for everybody on it.
 */
export function scopeFor(pack: TripPack): PartyScope {
  const participantIds = rosterFor(pack).map((person) => person.id);
  return {
    participantIds,
    partyIds: pack.party ? scopedParticipantIds(participantIds, pack.party) : participantIds,
  };
}

/** Update the roster length while preserving existing IDs and explicit plan subsets. */
export function setParticipantCount(pack: TripPack, count: number): TripPack {
  return resizeRoster(pack, count);
}

/** Edit a display name while preserving the stable identity used by every explicit set. */
export function renameParticipant(pack: TripPack, participantId: string, name: string): TripPack {
  const participants = (pack.participants ?? legacyRoster(pack)).map((person) =>
    person.id === participantId ? { ...person, name } : person,
  );
  return {
    ...pack,
    participants,
    rosterModel: "sets-v1",
    party: { participantIds: participants.map((person) => person.id) },
    friends: Math.max(0, participants.length - (pack.you === 0 ? 0 : 1)),
  };
}

/**
 * Reconcile the roster to an editable headcount. Existing identities/names are preserved; new
 * people get stable ids and editable placeholder names. Shrinking uses removeParticipant so every
 * explicit membership is cleaned up with the same invariant.
 */
export function resizeRoster(pack: TripPack, count: number): TripPack {
  const target = Math.max(0, Math.floor(Number(count) || 0));
  const legacy = pack.participants == null;
  const you = pack.you === 0 ? 0 : 1;
  let next: TripPack = {
    ...pack,
    participants: [...(pack.participants ?? legacyRoster(pack))],
    rosterModel: "sets-v1",
    you: 0,
    friends: target,
  };
  while ((next.participants?.length ?? 0) > target) {
    const last = next.participants![next.participants!.length - 1];
    next = removeParticipant(next, last.id);
  }
  while ((next.participants?.length ?? 0) < target) {
    const participants = [...(next.participants ?? [])];
    const ordinal = participants.length + 1;
    participants.push({ id: newParticipantId(), name: `Person ${ordinal}` });
    next = { ...next, participants };
  }
  return {
    ...next,
    rosterModel: "sets-v1",
    party: { participantIds: (next.participants ?? []).map((person) => person.id) },
    ...(legacy ? { you, friends: Math.max(0, target - you) } : {}),
  };
}

function legacyRoster(pack: TripPack): TripParticipant[] {
  const count = Math.max(0, Math.floor(Number(pack.friends ?? 0) || 0) + (pack.you === 0 ? 0 : 1));
  return Array.from({ length: count }, (_, i) => ({ id: `legacy-person-${i + 1}`, name: i === 0 && pack.you !== 0 ? "You" : `Person ${i + 1}` }));
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

/** One more person, named as a slot rather than as somebody. The editor renames them. */
export function newPerson(ordinal: number): TripParticipant {
  return { id: newParticipantId(), name: `Person ${Math.max(1, Math.floor(ordinal) || 1)}` };
}

/**
 * A pack whose roster has just been written, kept consistent with itself.
 *
 * `party` is the whole roster: the editor's list is who is coming, and a pack that narrows the party
 * further is doing something the editor does not offer yet, so it is not narrowed here. friends and
 * you are kept in step because validate.ts still reads them on a pack that has a roster.
 */
export function withRoster(pack: TripPack, people: readonly TripParticipant[]): TripPack {
  const you = pack.you === 0 ? 0 : 1;
  return {
    ...pack,
    participants: people.map((person) => ({ ...person })),
    rosterModel: "sets-v1",
    party: { participantIds: people.map((person) => person.id) },
    you,
    friends: Math.max(0, people.length - you),
  };
}

/* ----------------------------------------------------------------- the groups
 *
 * A named configuration of persons — a couple, a room, the ones who took the train — whose
 * per-person budget lines combine into a budget of their own on the money page. Groups may
 * overlap, because a person is in more than one configuration at once, and nobody is removed
 * from anything here: that is removeParticipant's job, and it already cleans every group.
 */

/** A group, written. A stable id, a name, and no member twice. */
export function withGroup(pack: TripPack, name: string, memberIds: readonly string[]): TripPack {
  const trimmed = name.trim().slice(0, 60);
  if (!trimmed) return pack;
  return {
    ...pack,
    groups: [
      ...(pack.groups ?? []),
      { id: newGroupId(), name: trimmed, participantIds: [...new Set(memberIds)] },
    ],
  };
}

/** A group, struck off. The plan's own blocks and costs are not the group's to change. */
export function withoutGroup(pack: TripPack, groupId: string): TripPack {
  return { ...pack, groups: (pack.groups ?? []).filter((group) => group.id !== groupId) };
}

/** The groups as they resolve against the roster: strangers dropped, roster order kept. */
export function groupMembers(pack: TripPack, groupId: string): string[] {
  const group = (pack.groups ?? []).find((g) => g.id === groupId);
  const roster = rosterFor(pack).map((person) => person.id);
  return group ? scopedParticipantIds(roster, { participantIds: group.participantIds }) : [];
}

function newGroupId(): string {
  return `group-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}

/* ------------------------------------------------------------------ the agreement
 *
 * The plan is settled when everybody named on it has agreed to it, and the itinerary publishes
 * only then. Agreement is a person's own press on The Plan — found by the email on their roster
 * row, so nobody agrees for somebody else — and it can be taken back while the plan still moves.
 */

export interface Consensus {
  /** True when the itinerary is published: everybody named has agreed, or nobody is named to ask. */
  settled: boolean;
  /** The participant ids that have agreed. */
  agreed: string[];
  /** The participant ids still to agree. */
  waiting: string[];
  /**
   * Who gave each agreement, where it was given through somebody's press link rather than by the
   * person. Absent means the person themselves, which is what every agreement made on The Plan is.
   */
  agreedBy: Record<string, "self" | "proxy">;
}

/**
 * One person's agreement given, or taken back.
 *
 * The press has two doors — the button on The Plan, for somebody signed in, and the person's own press
 * link, for somebody who may have no account at all — and both must write the same thing. So the write
 * lives here rather than in either action, for the same reason every other plan edit does.
 *
 * A stranger's agreement is dropped rather than stored: `agreed` is a set of roster ids, and an id
 * that is on nobody's row would sit in the list looking like a consensus. validate.ts calls that an
 * error; this makes it impossible to write in the first place.
 */
export function withAgreement(
  pack: TripPack,
  participantId: string,
  agreed: boolean,
  by: "self" | "proxy" = "self",
): TripPack {
  const named = Array.isArray(pack.participants) ? pack.participants : null;
  if (!named || !named.some((person) => person.id === participantId)) return pack;

  const current = pack.agreed ?? [];
  const agreedBy = { ...(pack.agreedBy ?? {}) };
  if (agreed) agreedBy[participantId] = by;
  else delete agreedBy[participantId];

  return {
    ...pack,
    agreed: agreed ? [...new Set([...current, participantId])] : current.filter((id) => id !== participantId),
    agreedBy,
  };
}

/**
 * Where the plan stands.
 *
 * A pack that names nobody — a headcount, a plan written before sets — is settled by default: it
 * has no people to ask and no consensus to reach, and its itinerary has always been visible.
 * Strangers in the agreement list are ignored rather than counted, because an id that is on
 * nobody's row agrees with nothing.
 */
export function consensusOf(pack: TripPack): Consensus {
  const named = Array.isArray(pack.participants) ? pack.participants : null;
  if (!named) return { settled: true, agreed: [], waiting: [], agreedBy: {} };

  const namedIds = new Set(named.map((person) => person.id));
  const agreed = [...new Set(pack.agreed ?? [])].filter((id) => namedIds.has(id));
  const agreedSet = new Set(agreed);
  const waiting = named.filter((person) => !agreedSet.has(person.id)).map((person) => person.id);

  // Only the agreements that counted keep their attribution: an entry for somebody who is no longer on
  // the roster is not an answer to anything, and the page asks this map about people, not about ids.
  const agreedBy: Record<string, "self" | "proxy"> = {};
  agreed.forEach((id) => {
    agreedBy[id] = pack.agreedBy?.[id] === "proxy" ? "proxy" : "self";
  });

  return { settled: waiting.length === 0, agreed, waiting, agreedBy };
}

/**
 * The roster person whose email this is — the one whose agreement this viewer can give.
 *
 * Null for an anonymous roster, for a viewer with no address, and for a viewer whose address is on
 * no row: agreeing belongs to the people coming, and it is not the app's place to guess which of
 * them is at the keyboard.
 */
export function viewerParticipant(pack: TripPack, email: string | null | undefined): TripParticipant | null {
  const named = Array.isArray(pack.participants) ? pack.participants : null;
  if (!named || !email) return null;
  const wanted = normaliseEmail(email);
  return named.find((person) => person.email && normaliseEmail(person.email) === wanted) ?? null;
}

function newParticipantId(): string {
  return `person-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}
