import { GUEST_RSVPS, SLOTS, type BlockAnswer, type Guest, type TripItem, type TripPack } from "./types";
import { slotForTime } from "./blocks";
import { ROLE_LABELS } from "./roles";

// What a pack must get right, as a function rather than as assertions buried in a test file.
//
// A port of the contract half of the prototype's tools/verify-trips.js. The prototype could only
// report these while running its verifier; making it a module means the same rules can be shown to
// whoever wrote the pack — and, later, to whoever is editing one in the app.
//
// Two checks at the bottom did not exist in the prototype: one for the things that make a pack
// reachable at all. A pack that names nobody is visible to nobody, which is deliberate, so that is
// a warning rather than an error.

export type Level = "error" | "warning";

export interface Problem {
  level: Level;
  /** Where to look: "days[3].items[1]", "budget.categories", "people". */
  where: string;
  message: string;
}

export const VALID_KINDS = ["activity", "food", "transport", "rest"] as const;
export const VALID_OWNERS = ["all", "you", "friend", "shared"] as const;
export const VALID_SOURCES = ["flights", "lodging", "buffer"] as const;
export const VALID_BASES = ["each", "once"] as const;
export const VALID_SLOTS = SLOTS;
export const VALID_RSVPS = GUEST_RSVPS;

/** Lowers as it goes, so the check is the same for "Tom@Example.com" and "tom@example.com". */
const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s).trim());

/**
 * True for a real address, for a blank field, and for nothing at all.
 *
 * An absent or empty optional email is not a typo: it is the state of a guest whose address nobody
 * has yet, or of a field somebody cleared, and the editor writes a blank back rather than deleting
 * the key. So the check is "if there is one, it has to be one" — the same rule the People page
 * follows when it decides whether to offer to put somebody on the event. A value that is neither
 * blank nor a string ("undefined" spelled out, a number) falls through to the address check and is
 * refused there, which is where it belongs: it is a value nothing meant to write.
 */
const isEmailOrBlank = (s: unknown) => s == null || !String(s).trim() || looksLikeEmail(String(s));

export function validatePack(pack: TripPack, opts: { slug?: string } = {}): Problem[] {
  const out: Problem[] = [];
  const error = (where: string, message: string) => out.push({ level: "error", where, message });
  const warn = (where: string, message: string) => out.push({ level: "warning", where, message });

  /* ---------------------------------------------------------------- required */
  if (typeof pack.slug !== "string" || !pack.slug) {
    error("slug", "A pack needs a slug: links, storage and the folder all key off it.");
  } else {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(pack.slug)) {
      error("slug", `"${pack.slug}" is not usable in a url. Lower case letters, numbers and dashes only.`);
    }
    if (opts.slug && pack.slug !== opts.slug) {
      error("slug", `The pack says "${pack.slug}" but it is registered as "${opts.slug}". They have to match.`);
    }
  }

  if (typeof pack.name !== "string" || !pack.name) error("name", "A pack needs a name: it is the nav, the title and the footer.");

  if (!Number.isInteger(pack.year)) error("year", `Year must be a whole number, not ${String(pack.year)}.`);
  if (!Number.isInteger(pack.startMonth) || pack.startMonth < 1 || pack.startMonth > 12) {
    error("startMonth", `startMonth is 1 to 12, not ${String(pack.startMonth)}.`);
  }
  if (!Number.isInteger(pack.startDay) || pack.startDay < 1 || pack.startDay > 31) {
    error("startDay", `startDay is 1 to 31, not ${String(pack.startDay)}.`);
  }
  if (!Array.isArray(pack.days) || !pack.days.length) {
    error("days", "A pack needs at least one day. The length of the trip comes from this list.");
  }

  const days = Array.isArray(pack.days) ? pack.days : [];

  // 31 February is a real thing to type, and it silently becomes 2 or 3 March.
  if (Number.isInteger(pack.year) && Number.isInteger(pack.startMonth) && Number.isInteger(pack.startDay)) {
    const start = new Date(Date.UTC(pack.year, pack.startMonth - 1, pack.startDay));
    if (start.getUTCMonth() !== pack.startMonth - 1 || start.getUTCDate() !== pack.startDay) {
      error("startMonth/startDay", `${pack.year}-${pack.startMonth}-${pack.startDay} is not a real date.`);
    }
  }

  if (pack.dayCount != null) {
    if (!Number.isInteger(pack.dayCount) || pack.dayCount < 1 || pack.dayCount > days.length) {
      error("dayCount", `dayCount is ${pack.dayCount} but there are ${days.length} days. It can only show fewer.`);
    }
  }

  // A pack either names its people or counts them. Both are legitimate; which one it is decides
  // whether "friends" is a count of anything at all.
  const hasRoster = Array.isArray(pack.participants);

  if (pack.friends != null && (!Number.isInteger(pack.friends) || pack.friends < (hasRoster ? 0 : 1))) {
    error(
      "friends",
      hasRoster
        ? `friends is a whole number, 0 or more, not ${String(pack.friends)}. A pack with a roster counts its people there.`
        : `friends is a whole number, 1 or more, not ${String(pack.friends)}.`,
    );
  }
  if (pack.you != null && pack.you !== 0 && pack.you !== 1) {
    error("you", `you is 0 (an all-friends trip) or 1, not ${String(pack.you)}.`);
  }

  const participantIds = (pack.participants ?? []).map((p) => p.id);
  const participantUniverse = new Set(participantIds);
  if (participantIds.some((id, i) => !id || participantIds.indexOf(id) !== i)) {
    error("participants", "Participant ids must be non-empty and unique.");
  }
  (pack.participants ?? []).forEach((person, i) => {
    if (!person.name?.trim()) error(`participants[${i}].name`, "Give each participant a display name.");
    if (person.email && !looksLikeEmail(person.email)) {
      error(`participants[${i}].email`, `\"${person.email}\" is not an email address.`);
    }
  });

  /**
   * The guest list.
   *
   * A guest is somebody invited, not somebody the money divides between — see Guest in types.ts — so
   * nothing here is checked against the roster and nothing here is checked against a cost. What is
   * checked is what would make the page lie: a guest with no name to call them, an answer that is not
   * one of the three a person can give, a negative number of plus-ones (which would eat into the
   * heads the caterer is told about), and an address that will not parse.
   *
   * An address that is merely ABSENT is not a problem, and neither is a blank one: most of a guest
   * list is names on a piece of paper, and "we have no email for them" is the ordinary state of an
   * invitation rather than a fault in the data.
   */
  const guestIds = (pack.guests ?? []).map((guest) => guest.id);
  if (guestIds.some((id, i) => !id || guestIds.indexOf(id) !== i)) {
    error("guests", "Guest ids must be non-empty and unique.");
  }
  (pack.guests ?? []).forEach((guest: Guest, i) => {
    if (!guest.name?.trim()) error(`guests[${i}].name`, "Give each guest a name, or take them off the list.");
    if (!(VALID_RSVPS as readonly string[]).includes(guest.rsvp)) {
      error(
        `guests[${i}].rsvp`,
        `"${String(guest.rsvp)}" is not an answer. Use one of: ${VALID_RSVPS.join(", ")}. Waiting is what nobody having answered means.`,
      );
    }
    if (guest.plusOnes != null && (!Number.isInteger(guest.plusOnes) || guest.plusOnes < 0)) {
      error(`guests[${i}].plusOnes`, `Plus-ones is a whole number, 0 or more, not ${String(guest.plusOnes)}.`);
    }
    if (!isEmailOrBlank(guest.email)) {
      error(`guests[${i}].email`, `"${String(guest.email)}" is not an email address.`);
    }
  });
  /**
   * The roles: who is answerable for each area of the event.
   *
   * A role pointing at somebody who is not on the roster is an ERROR, for exactly the reason a
   * stranger's answer is one: the page would show a person's name against an area while the roster
   * says that person is not coming, and the plan would have nobody to ask. It is the same check
   * checkOwner() makes on a block, one level up — and, like that one, it can only be made against a
   * pack that HAS a roster.
   *
   * Empty role text is an error too, because the key IS the role: a role called nothing cannot be
   * shown, asked about or chased, and an empty name against a person is a line that looks like a job
   * somebody has. (The seed's gaps are empty values, not empty names — see emptyRoles().)
   *
   * A pack with no roster gets a WARNING rather than an error, matching what checkOwner() says about
   * a plan that names nobody: the roles are real, and there is nobody they can be shown against yet.
   */
  Object.entries(pack.roles ?? {}).forEach(([role, holder]) => {
    if (!role.trim()) {
      error("roles", `There is a role with no name, held by "${String(holder)}". A role is the area itself, so it has to be called something.`);
      return;
    }
    // NOBODY IS A HOLDER TOO. An area with an empty string against it is one nobody has taken on, which
    // is the state every one of a BBQ's thirteen starts in and what the People page draws as a gap to
    // fill — "it names nobody" is the rule's own wording. Only a role naming somebody who is NOT coming
    // is the error this check exists for, and it could not fire before because a pack with no roster
    // skipped the whole comparison.
    const holderId = String(holder ?? "").trim();
    if (!holderId) return;
    if (hasRoster && !participantUniverse.has(holderId)) {
      error(
        `roles["${role}"]`,
        `The person on ${role} is not on the roster ("${holderId}"). A role names somebody who is coming, or it names nobody.`,
      );
    }
  });
  if (!hasRoster && Object.keys(pack.roles ?? {}).length) {
    warn(
      "roles",
      `This pack sorts out who is on what (${ROLE_LABELS.filter((role) => role in (pack.roles ?? {})).length} of the areas it knows), but it has no roster, so nobody can be shown on any of them.`,
    );
  }

  const groupIds = (pack.groups ?? []).map((group) => group.id);  if (groupIds.some((id, i) => !id || groupIds.indexOf(id) !== i)) {
    error("groups", "Group ids must be non-empty and unique.");
  }
  (pack.groups ?? []).forEach((group, i) => {
    if (!group.name?.trim()) error(`groups[${i}].name`, "Give each group a name.");
    if (participantUniverse.size && (group.participantIds ?? []).some((id) => !participantUniverse.has(id))) {
      error(`groups[${i}].participantIds`, "A group refers to a participant outside the trip set.");
    }
  });

  const validateExplicitIds = (where: string, ids?: string[]) => {
    if (!Array.isArray(ids)) return;
    if (new Set(ids).size !== ids.length) error(where, "A participant may appear only once in a set.");
    if (participantUniverse.size && ids.some((id) => !participantUniverse.has(id))) {
      error(where, "This set refers to a participant outside the trip roster.");
    }
  };

  /**
   * One cost block's participant set, checked against the roster.
   *
   * Nobody-on-the-line is a WARNING and not an error, because it is not wrong so much as invisible:
   * the price stays on the page, the money reaches no one's total, and it reads as free. Clearing the
   * set means everybody, which is what the editor offers and what a pack written before sets meant.
   */
  const checkScope = (where: string, set: { participantIds?: string[] } | undefined) => {
    const ids = set?.participantIds;
    if (!Array.isArray(ids)) return;
    validateExplicitIds(where, ids);
    if (!hasRoster) {
      warn(where, "This line names people, but the pack has no roster, so the cost lands on nobody.");
      return;
    }
    if (participantUniverse.size && !ids.some((id) => participantUniverse.has(id))) {
      warn(where, "This line is scoped to nobody on the trip, so it costs nothing. Give it somebody, or clear the set.");
    }
  };

  /**
   * What people have said about their own place on a block.
   *
   * An answer keyed by somebody who is not on the trip is an error rather than a warning, because
   * answeredIds() ignores it: the plan would hold a person's "yes" that counts for nothing, and the
   * money would quietly disagree with the page that looks like it recorded it. That is the one thing
   * this app refuses to do with money.
   */
  const checkAnswers = (where: string, answers?: Record<string, BlockAnswer>) => {
    if (!answers) return;
    if (participantUniverse.size) {
      const strangers = Object.keys(answers).filter((id) => !participantUniverse.has(id));
      if (strangers.length) {
        error(where, `An answer here is from somebody outside the trip roster (${strangers.join(", ")}).`);
      }
    }
    Object.entries(answers).forEach(([id, answer]) => {
      if (typeof answer?.in !== "boolean") {
        error(where, `${id} has an answer that is neither in nor out.`);
      }
      if (answer?.by !== "self" && answer?.by !== "proxy") {
        error(where, `${id} has an answer nobody can be said to have given: "${answer?.by}".`);
      }
    });
  };

  /**
   * Who is looking after a block, checked against the roster.
   *
   * An owner who is not on the trip is an error for the same reason a stranger's answer is: the page
   * would show a name against the work while the roster says that person is not coming, and the plan
   * would have nobody to chase. It costs no money either way, which is exactly why it has to be said
   * out loud rather than noticed later.
   */
  const checkOwner = (where: string, owner?: string) => {
    if (!owner) return;
    if (participantUniverse.size && !participantUniverse.has(owner)) {
      error(where, `The person looking after this is not on the trip roster ("${owner}").`);
    }
    if (!hasRoster) {
      warn(where, "This line names somebody to look after it, but the pack has no roster, so nobody can be shown as on the job.");
    }
  };

  /* ------------------------------------------------------------------ money */
  const anyCost =
    days.some(
      (d) =>
        (d.items || []).some((i) => Number(i.cost) > 0) || (d.lodging && Number(d.lodging?.cost) > 0),
    ) || Number(pack.budget?.flightsPerPerson) > 0;

  if (anyCost && !pack.currency?.symbol) {
    error("currency.symbol", "The pack has costs but no currency symbol, so every figure would print bare.");
  }

  /* ------------------------------------------------------------------- days */
  const places = new Set((pack.stays || []).map((s) => s.place));
  const unknownPlaces = new Set<string>();
  const badKinds: string[] = [];

  days.forEach((d, i) => {
    const n = i + 1;
    // A DAY WITH NO WORDS IS A DAY SOMEBODY HAS NOT WRITTEN YET, and since a new event opens blank
    // that is the ordinary case rather than a broken pack. Same reasoning as the empty-list warning
    // below, and the same lesson: a validator that refuses what the app makes on purpose is refusing
    // the app's own decision. The plan is readable — it is just early.
    if (!d.city) warn(`days[${i}]`, `Day ${n} has no city yet.`);
    if (!d.title) warn(`days[${i}]`, `Day ${n} has no title yet.`);
    if (!Array.isArray(d.items)) {
      error(`days[${i}].items`, `Day ${n} has no list of blocks at all.`);
    } else if (!d.items.length) {
      // A WARNING RATHER THAN AN ERROR, because the app makes these on purpose: blankDay() gives a
      // new day no blocks, and the editor's add-a-day uses it. "A day the organiser has not planned is
      // a real thing to see" is the sentence in edit.ts, and a validator that refused it would be
      // refusing the app's own decision — which is exactly what happened when validatePack() was first
      // called at the save door: adding a day threw. The plan is readable; it is just early.
      warn(`days[${i}].items`, `Day ${n} has nothing on it yet.`);
    }
    if (d.lodging?.place && places.size && !places.has(d.lodging.place)) {
      unknownPlaces.add(d.lodging.place);
    }
    if (d.lodging?.basis && !(VALID_BASES as readonly string[]).includes(d.lodging.basis)) {
      error(
        `days[${i}].lodging.basis`,
        `"${d.lodging.basis}" is not a basis. Use one of: ${VALID_BASES.join(", ")}. Omit it for a room, which is shared.`,
      );
    }
    checkScope(`days[${i}].lodging.participants`, d.lodging?.participants);
    checkAnswers(`days[${i}].lodging.answers`, d.lodging?.answers);
    (d.items || []).forEach((it, j) => {
      // A WARNING, not an error, for the same reason an empty day is: the editor's own add-a-block
      // puts a row on the page with nothing in it yet, and the person fills it in afterwards. An
      // unlabelled block is UNFINISHED, not unreadable — it renders as a blank line, which is what the
      // page already shows. Refusing the save was refusing the app's own flow.
      if (!it.label) warn(`days[${i}].items[${j}]`, `Day ${n} item ${j + 1} has no name yet.`);
      if (it.cost != null && typeof it.cost !== "number") {
        error(`days[${i}].items[${j}].cost`, `Day ${n} item ${j + 1} has a cost that is not a number.`);
      }
      if (it.basis && !(VALID_BASES as readonly string[]).includes(it.basis)) {
        error(
          `days[${i}].items[${j}].basis`,
          `Day ${n} item ${j + 1} has basis "${it.basis}". Use one of: ${VALID_BASES.join(", ")}.`,
        );
      }
      if (it.slot && !(VALID_SLOTS as readonly string[]).includes(it.slot)) {
        error(
          `days[${i}].items[${j}].slot`,
          `Day ${n} item ${j + 1} has slot "${it.slot}". Use one of: ${VALID_SLOTS.join(", ")}, or leave it out for a thing on the day with no time of its own.`,
        );
      }
      // A time and a slot are two answers to the same question, and a plan can hold both. The board
      // shows the disagreement rather than picking one, so this says it out loud too.
      const belongs = slotForTime(it.time);
      if (it.slot && belongs && belongs !== it.slot) {
        warn(
          `days[${i}].items[${j}].slot`,
          `Day ${n} item ${j + 1} is at ${it.time}, which is in the ${belongs}, but it sits in the ${it.slot}.`,
        );
      }
      checkScope(`days[${i}].items[${j}].participants`, it.participants);
      checkAnswers(`days[${i}].items[${j}].answers`, it.answers);
      checkOwner(`days[${i}].items[${j}].owner`, it.owner);
      if (it.kind && !(VALID_KINDS as readonly string[]).includes(it.kind)) {
        badKinds.push(`day ${n}: "${it.kind}"`);
      }
      if (it.cat && !(pack.budget?.categories || []).some((c) => c.id === it.cat)) {
        // Not fatal: an unknown cat falls back to the default category. Worth saying out loud
        // because the money still lands somewhere, just not where the pack intended.
        warn(`days[${i}].items[${j}].cat`, `"${it.cat}" is not one of the pack's categories, so this cost falls to the default one.`);
      }
    });
  });

  /* ------------------------------------------------------------------ the tray */
  //
  // Blocks written down and not placed. Held to the same standard as a block on a day — a label, a
  // cost that is a number, a slot the app knows — because they become one the moment somebody moves
  // them. What is deliberately not checked is that they cost anything: an unpriced idea is what a
  // tray is for.
  (pack.pool ?? []).forEach((block, i) => {
    if (!block.label) error(`pool[${i}]`, "A block in the tray has no label.");
    if (block.cost != null && typeof block.cost !== "number") {
      error(`pool[${i}].cost`, "A block in the tray has a cost that is not a number.");
    }
    if (block.slot && !(VALID_SLOTS as readonly string[]).includes(block.slot)) {
      error(`pool[${i}].slot`, `"${block.slot}" is not a slot. Use one of: ${VALID_SLOTS.join(", ")}.`);
    }
    if (block.kind && !(VALID_KINDS as readonly string[]).includes(block.kind)) {
      error(`pool[${i}].kind`, `"${block.kind}" is not a kind. Use one of: ${VALID_KINDS.join(", ")}.`);
    }
    checkScope(`pool[${i}].participants`, block.participants);
  });

  // One block, one place. An id that appears twice means a move would take the wrong one, and the
  // board addresses blocks by position precisely because a plan can predate ids — so a duplicate is
  // a mistake worth catching rather than a state worth tolerating.
  const blockIds: { id: string; where: string }[] = [];
  days.forEach((d, i) => {
    (d.items ?? []).forEach((it: TripItem, j) => {
      if (it.id) blockIds.push({ id: it.id, where: `days[${i}].items[${j}]` });
    });
  });
  (pack.pool ?? []).forEach((block, i) => {
    if (block.id) blockIds.push({ id: block.id, where: `pool[${i}]` });
  });
  const firstSeen = new Map<string, string>();
  blockIds.forEach(({ id, where }) => {
    const seen = firstSeen.get(id);
    if (seen) error(where, `This block has the same id as ${seen}, so the two are one block as far as a move is concerned.`);
    else firstSeen.set(id, where);
  });

  (pack.packing ?? []).forEach((category, i) => category.items.forEach((item, j) =>
    validateExplicitIds(`packing[${i}].items[${j}].participants`, item.participants),
  ));
  (pack.bookings ?? []).forEach((booking, i) => validateExplicitIds(`bookings[${i}].participants`, booking.participants));
  (pack.links ?? []).forEach((group, i) => group.items.forEach((item, j) =>
    validateExplicitIds(`links[${i}].items[${j}].participants`, item.participants),
  ));

  if (badKinds.length) {
    error("days[].items[].kind", `Unknown kind${badKinds.length > 1 ? "s" : ""} (${badKinds.join(", ")}). Use one of: ${VALID_KINDS.join(", ")}.`);
  }
  if (unknownPlaces.size) {
    error("days[].lodging.place", `${Array.from(unknownPlaces).join(", ")} is slept in but is not in stays, so the route and the group-size table cannot use it.`);
  }

  /* ------------------------------------------------------- budget categories */
  const cats = pack.budget?.categories || [];
  if (cats.length) {
    const ids = cats.map((c) => c.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dupes.length) error("budget.categories", `Two categories share an id: ${Array.from(new Set(dupes)).join(", ")}.`);

    cats.forEach((c, i) => {
      if (!c.id) error(`budget.categories[${i}]`, "A category has no id, so no item can name it.");
      if (!c.label) error(`budget.categories[${i}]`, `Category "${c.id}" has no label.`);
      if (!c.color) error(`budget.categories[${i}]`, `Category "${c.id}" has no colour, so it would be invisible in the chart.`);
      if (c.source && !(VALID_SOURCES as readonly string[]).includes(c.source)) {
        error(`budget.categories[${i}].source`, `"${c.source}" is not a source. Use one of: ${VALID_SOURCES.join(", ")}.`);
      }
    });

    const sources = cats.filter((c) => c.source).map((c) => c.source as string);
    const sourceDupes = sources.filter((s, i) => sources.indexOf(s) !== i);
    if (sourceDupes.length) {
      error("budget.categories", `Two categories claim the same source (${Array.from(new Set(sourceDupes)).join(", ")}), so that money would be counted twice.`);
    }
    if (!cats.some((c) => !c.source)) {
      error("budget.categories", "Every category claims a source, so an item's own cost has nowhere to land. One category must have no source.");
    }

    // A fixed cost with no category claiming its source is money computeBudget() leaves out entirely:
    // it is in the pack, the trip's total quietly does not include it, and nothing else would say so.
    for (const [source, field] of [
      ["flights", "flightsPerPerson"],
      ["buffer", "bufferPerDay"],
    ] as const) {
      if (Number(pack.budget?.[field]) > 0 && !cats.some((c) => c.source === source)) {
        error(
          `budget.${field}`,
          `There is ${field} to pay but no category with source "${source}", so the budget page would leave it out.`,
        );
      }
    }

    // The room is the same bargain, and it was the one still missing. A day with a price on its
    // accommodation and no category claiming lodging loses that money from the total — and therefore
    // from the per-person ledger that is built from the same figures, so the one line an organiser
    // would look at to see who owes what is the line that goes quiet.
    const roomMoney = days.reduce((sum, d) => sum + (Number(d.lodging?.cost) || 0), 0);
    if (roomMoney > 0 && !cats.some((c) => c.source === "lodging")) {
      error(
        "budget.categories",
        'There is accommodation to pay for but no category with source "lodging", so the budget page would leave it out.',
      );
    }
  }

  /* ------------------------------------------------- packing, bookings, links */
  (pack.packing || []).forEach((cat, i) => {
    if (!cat.category || !Array.isArray(cat.items) || !cat.items.length) {
      error(`packing[${i}]`, "A packing category needs a name and at least one item, or it renders as an empty box.");
    }
    (cat.items || []).forEach((it, j) => {
      if (it.owner && !(VALID_OWNERS as readonly string[]).includes(it.owner)) {
        error(`packing[${i}].items[${j}].owner`, `"${it.owner}" is not an owner. Use one of: ${VALID_OWNERS.join(", ")}.`);
      }
    });
  });

  (pack.bookings || []).forEach((b, i) => {
    if (!b.what || !b.when || typeof b.done !== "boolean") {
      error(`bookings[${i}]`, `"${b.what || "(nothing)"}" needs what, when and done — done has to be true or false so the table can show its status.`);
    }
  });

  (pack.links || []).forEach((g, i) => {
    if (!g.label) error(`links[${i}]`, "A link group needs a label.");
    (g.items || []).forEach((it, j) => {
      if (!it.title) error(`links[${i}].items[${j}]`, "A link needs a title.");
      if (it.url && !/^https?:\/\//.test(it.url)) {
        error(`links[${i}].items[${j}].url`, `"${it.url}" is not an http(s) address. Leave it empty to show a "no link yet" badge instead.`);
      }
    });
  });

  /* -------------------------------------------------------------- who can see it */
  const people = pack.people || [];
  people.forEach((p, i) => {
    // A blank address is a field somebody cleared rather than one they got wrong, and the same
    // bargain the guests above make: if there is an address, it has to be an address.
    if (!isEmailOrBlank(p.email)) {
      error(`people[${i}].email`, `"${String(p.email)}" is not an email address, and access is decided by matching one.`);
    }
  });
  if (!people.length) {
    warn("people", "This pack names nobody, so nobody can see it. Add a people list to let anybody in.");
  }

  return out;
}

export function errorsOnly(problems: Problem[]): Problem[] {
  return problems.filter((p) => p.level === "error");
}

export function describeProblems(problems: Problem[]): string {
  return problems.map((p) => `${p.level === "error" ? "ERROR" : "warn "} ${p.where}: ${p.message}`).join("\n");
}
