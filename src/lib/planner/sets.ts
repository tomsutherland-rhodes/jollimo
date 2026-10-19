import { scopedParticipantIds, type PartyScope } from "./money";
import { pruneRoles } from "./roles";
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
    // A role is an area somebody is answerable for, and the person answerable for it has just left.
    // The role goes back to being nobody's rather than pointing at a person the roster does not have
    // — which is what validate.ts refuses, and for the same reason: the page would show a name
    // against the work while the plan had nobody to ask.
    roles: pruneRoles(pack, participants.map((person) => person.id)),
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
        // block would say a person who is not coming is still on the job.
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
 * A roster of slots, written down rather than derived.
 *
 * A seed knows how many people the money divides between and nothing else, so it opens with "You" and
 * "Person 2", "Person 3" — prompts to be renamed, the same bargain as travel's "First base". The point
 * of writing them into `participants` rather than leaving `friends`/`you` to imply them is the ID: a
 * derived roster names its people `legacy-person-2`, which is a fact about the format rather than about
 * a person, and every link minted for one has to be looked up through the same derivation to be found.
 * A stored id is a stable handle for a link, a role and a block's who's-in from the moment it is made.
 */
export function namedSlots(count: number): TripParticipant[] {
  const total = Math.max(1, Math.floor(count) || 1);
  return [
    { id: "person-you", name: "You" },
    ...Array.from({ length: total - 1 }, (_, i) => ({
      id: `person-${i + 2}`,
      name: `Person ${i + 2}`,
    })),
  ];
}

/**
 * A pack whose roster has just been written, kept consistent with itself.
 *
 * `party` is the whole roster: the editor's list is who is coming, and a pack that narrows the party
 * further is doing something the editor does not offer yet, so it is not narrowed here. friends and
 * you are kept in step because validate.ts still reads them on a pack that has a roster.
 *
 * The ROLES are pruned against the list that was just written, for the same reason the blocks are:
 * a role is an area somebody is answerable for, and the write that takes somebody off the roster has
 * to take their area off them with it. Doing it here rather than at each call site is what makes that
 * true of every roster write there will ever be — the People page's Save, the row's Remove, a
 * template, a script — rather than of the ones somebody remembered.
 */
export function withRoster(pack: TripPack, people: readonly TripParticipant[]): TripPack {
  const you = pack.you === 0 ? 0 : 1;
  const ids = people.map((person) => person.id);
  return {
    ...pack,
    participants: people.map((person) => ({ ...person })),
    rosterModel: "sets-v1",
    party: { participantIds: ids },
    roles: pruneRoles(pack, ids),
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

function newParticipantId(): string {
  return `person-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}
