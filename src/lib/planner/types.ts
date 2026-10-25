// What a trip pack is.
//
// A port of the prototype's contract, which is documented in the module README and enforced by
// tests/planner-pack.test.ts — itself a port of tools/verify-trips.js. Nothing in this file knows
// about presentation: the renderers read these and decide.
//
// Only required: slug, name, year, startMonth, startDay, days[]. Everything else is optional and
// the renderers hide a section they have no data for rather than leaving an empty heading behind.

export type ItemKind = "activity" | "food" | "transport" | "rest";
export type Owner = "all" | "you" | "friend" | "shared";
export type CategorySource = "flights" | "lodging" | "buffer";
export type DateStyle = "long" | "medium" | "short" | "iso" | "weekday";

/**
 * The part of a day a block sits in.
 *
 * Three, and not an hour: this is a weekend away, and "Saturday afternoon" is the unit people plan
 * in. A block with no slot is on the day but not at a time, which is an answer rather than a gap —
 * the board has a row for it under the day's name.
 *
 * A slot is coarser than `time`, which stays as the optional exact moment on a block. The board shows
 * both: the slot decides which row, the time decides where in it.
 */
export type Slot = "morning" | "afternoon" | "evening";

export const SLOTS: Slot[] = ["morning", "afternoon", "evening"];

export function isSlot(value: unknown): value is Slot {
  return value === "morning" || value === "afternoon" || value === "evening";
}

/**
 * Who pays a cost.
 *
 *   "each"  everybody pays it: a flight seat, a dinner, a ticket
 *   "once"  paid once between everybody: a room, a taxi, a guide
 *
 * A shared cost is divided between the party the moment it is attributed, so every figure the app
 * shows stays per person and the group total is still per person × people.
 *
 * Absent means "each", for an item and for a room alike. That is not an opinion about rooms — it is
 * what a cost with no basis has always meant, and every figure stored before this existed was typed
 * into a field labelled "each". Reading those as shared would quietly cut a price in five. The
 * editor proposes "once" for a new room, which is usually right, and writes it down explicitly.
 */
export type ItemBasis = "each" | "once";

/** A stable participant identity. Membership and costs refer to ids, never display names. */
export interface TripParticipant {
  id: string;
  name: string;
  email?: string;
}

/** A reusable, named set of participants, e.g. "Room 1" or "Saturday hikers". */
export interface TripGroup {
  id: string;
  name: string;
  participantIds: string[];
}

/**
 * What somebody said about coming, when what they were asked was an invitation.
 *
 * "waiting" rather than "maybe", and it is the state a row starts in: nobody has answered yet, and
 * everywhere else in this app an absent answer has to read honestly rather than as a silent yes.
 */
export type GuestRsvp = "yes" | "no" | "waiting";

export const GUEST_RSVPS: GuestRsvp[] = ["yes", "no", "waiting"];

export function isGuestRsvp(value: unknown): value is GuestRsvp {
  return value === "yes" || value === "no" || value === "waiting";
}

/**
 * Somebody who is invited.
 *
 * A GUEST IS NOT A PARTICIPANT, and the two lists have nothing to do with each other. Participants
 * are who the money divides between — they are on the roster, a block can be scoped to them, and
 * every shared cost is split across them. A guest is somebody who was asked to come: they have an
 * RSVP, a dietary note and possibly a plus-one, and they have no share of anything. A party has
 * forty guests and four people paying; a wedding has a hundred and fifty guests, four people paying
 * and a very different figure on the invoice.
 *
 * Engine-level rather than a party's own: any event could have guests — a trip can invite people to
 * the dinner on the last night — and it is the MODULE that decides whether the page is one of its
 * own. Travel does not show it, and nothing about the model had to change for that.
 */
export interface Guest {
  /** Stable identity, minted when the guest is first saved — the same bargain as a block's id. */
  id: string;
  name: string;
  email?: string;
  /** Omitted means nobody has asked yet, which reads as "waiting" rather than as a yes. */
  rsvp: GuestRsvp;
  /** Anything the caterer has to know: "vegetarian", "no nuts", "dairy makes it worse". */
  diet?: string;
  /** How many extra heads this guest is bringing. Omitted means none. */
  plusOnes?: number;
}

/** Explicit participant set for an item. Missing means the live set of all trip members. */
export interface ParticipantSet {
  participantIds: string[];
}

export type CostAllocation = "equal" | "per-person";

export interface TripCategory {
  id: string;
  label: string;
  color: string;
  /** Where the money comes from. Omitted means itinerary items matching the id. */
  source?: CategorySource;
}

/**
 * What one person said about being in on one block.
 *
 * `in` is the answer and `by` is who gave it — them, or somebody they handed their link to. The
 * distinction is why this is an object rather than a boolean: a plan that says "Sage is out" should be
 * able to say whether Sage said so, because a proxy's "no" is a different fact from the person's.
 */
export interface BlockAnswer {
  in: boolean;
  by: "self" | "proxy";
  /**
   * When it was answered, to the second, ISO.
   *
   * ABSENT ON EVERY ANSWER GIVEN BEFORE THIS EXISTED, which is why it is optional and why anything showing
   * answers must cope with not knowing when one arrived: a plan written last month has answers and no
   * timestamps, and a feed that dropped them would look as though the answers had gone.
   */
  at?: string;
}

export interface TripItem {
  /**
   * Stable identity, minted when a block is first saved and kept for as long as it exists.
   *
   * This is what makes a MOVE a move rather than a delete and a re-create: the board carries this id
   * in a drag, and the renderer keys on it. An item without one is a plan written before blocks had
   * identities — it is given an id the next time its day is saved, or the first time it is moved.
   */
  id?: string;
  time?: string;
  label: string;
  detail?: string;
  /** The whole amount. Per person when basis is "each", shared when it is "once". */
  cost?: number;
  /** Who pays it. Omitted means "each". See ItemBasis. */
  basis?: ItemBasis;
  /** The set of people this cost applies to. Missing preserves the historical whole-trip scope. */
  participants?: ParticipantSet;
  /** Equal divides a shared total over the participant set; per-person charges each member the amount. */
  allocation?: CostAllocation;
  /**
   * What each person has said about their own place on this block, by participant id.
   *
   * A proposal and an answer are two different facts and the plan keeps both: `participants` says who
   * the thing is FOR — the room is for four — and this says who has confirmed it. The answer wins,
   * because it is the person's own: see answeredIds() in money.ts.
   */
  answers?: Record<string, BlockAnswer>;
  /**
   * The person looking after this block, by participant id.
   *
   * Who is ON a thing and who is RESPONSIBLE for it are different questions and both matter: everybody
   * is in on the boat, and somebody has to book it. ONE person, because two owners is a meeting rather
   * than a holiday — and a participant id rather than a name, so renaming somebody does not orphan
   * their responsibilities.
   *
   * It has nothing to do with money. An owner is a pair of hands, not a payer: assigning one moves no
   * figure in the budget, and there is a test that says so.
   */
  owner?: string;
  /** Which part of the day it sits in. Omitted means the day, with no time of its own. */
  slot?: Slot;
  /** Drives the timeline dot, and the budget category when `cat` is absent. */
  kind?: ItemKind;
  /** Overrides which budget category this cost lands in. */
  cat?: string;
}

export interface TripLodging {
  place: string;
  /** The room, per night — the whole price, not one person's share of it. */
  cost?: number;
  /** Omitted means "once", so the room is divided between the party rather than counted per head. */
  basis?: ItemBasis;
  /** Who sleeps here. Missing preserves historical whole-trip scope. */
  participants?: ParticipantSet;
  /** Equal divides the whole stay price over its participants; per-person charges each one. */
  allocation?: CostAllocation;
  /** Who has confirmed they are sleeping here. A room is a who's-in question like any other. */
  answers?: Record<string, BlockAnswer>;
}

export interface TripDay {
  city: string;
  title: string;
  tags?: string[];
  lodging?: TripLodging;
  note?: string;
  items?: TripItem[];
}

export interface TripStay {
  city?: string;
  place: string;
  nights?: number;
  checkIn?: string;
  checkOut?: string;
}

/**
 * Who may read this trip, and who may change it.
 *
 * Everyone listed has the same rights — there is no read-only tier. Access is an email match
 * against the signed-in account, which is how the app has always attached a person to something
 * by address, and it means no invitation has to be sent for this to work.
 */
export interface TripPerson {
  email: string;
  name?: string;
}

export interface TripBudget {
  /** Zero or omitted hides the target and the verdict that judges against it. */
  targetPerPerson?: number;
  flightsPerPerson?: number;
  /** Who the flight estimate is for. Omitted means the live whole-trip set. */
  flightsParticipants?: ParticipantSet;
  /** Per-person daily padding for the small stuff. */
  bufferPerDay?: number;
  /**
   * Compare each person against an even split, on the money page.
   *
   * Off unless it is asked for, because a split nobody agreed to is nobody's yardstick: the lines
   * are charged to the people they are for, and that is the whole of it. On for the plans where
   * even IS the agreement — a house split between its residents, say — and then the ledger says
   * how far each person stands from it.
   */
  evenSplit?: boolean;
  /**
   * What one place sells for, in the event's currency.
   *
   * ZERO OR OMITTED MEANS NOBODY IS SELLING ANYTHING, which is most events here: the money is a cost
   * being split between the people on it, and a break-even would be a question nobody asked. For a type
   * that can sell (EventModule.sellable) it is the number on the door, and then "how many places have to
   * go before the cost is covered" is the one figure a host with a price actually needs — the idea taken
   * from the standalone finance module, which gets this right and most budgeting tools do not.
   */
  pricePerPlace?: number;
  categories?: TripCategory[];
}

export interface TripCurrency {
  code?: string;
  symbol?: string;
  /** Used in prose: "in euros". */
  name?: string;
}

export interface TripPackingItem {
  text: string;
  owner?: Owner;
  /** Omitted means the live set of everyone; a list means exactly these people. */
  participants?: string[];
}

export interface TripPackingCategory {
  category: string;
  items: TripPackingItem[];
}

export interface TripBooking {
  what: string;
  when?: string;
  done?: boolean;
  cost?: number;
  note?: string;
  /** Omitted means the live set of everyone; a list means exactly these people. */
  participants?: string[];
}

export interface TripLinkItem {
  title: string;
  /** Empty renders as plain text with a "no link yet" badge rather than a dead link. */
  url?: string;
  note?: string;
  /** Omitted means the live set of everyone; a list means exactly these people. */
  participants?: string[];
}

export interface TripLinkGroup {
  label: string;
  blurb?: string;
  items: TripLinkItem[];
}

export interface TripEmergency {
  localEmergency?: string;
  friendPhone?: string;
  youPhone?: string;
  insurance?: string;
  embassy?: string;
}

export interface TripFooter {
  author?: string;
  lastUpdated?: string;
}

/** Used by both the weather band and the highlights list, which are both key/value pairs. */
export interface TripKv {
  k?: string;
  v?: string;
  label?: string;
  value?: string;
}

export interface TripRulesItem {
  strong?: string;
  text?: string;
}

export interface TripCopy {
  /**
   * What this kind of event calls itself, in one word.
   *
   * The money page says "whole trip" under a total, and a party reading "whole trip" is the app telling
   * somebody what they are having. Each type says its own word — a trip, a party, a braai, a visit — so
   * the same sentence is true on every page. Nothing here tries to inflect it: it is a noun dropped into
   * a slot, and a slot that needs a verb or a plural is written without one instead.
   */
  words: { thing: string };
  nav: Record<string, string>;
  overview: {
    eyebrow: string;
    lede: string;
    weatherTitle: string;
    weatherNote: string;
    summaryTitle: string;
    highlights: TripKv[];
    rules: { title?: string; items: TripRulesItem[] } | null;
  };
  route: { title: string; desc: string };
  cost: { title: string; desc: string };
  peek: { title: string; desc: string; count: number };
  itinerary: { title: string; lede: string; note: string };
  budget: {
    splitTitle: string;
    splitDesc: string;
    perCategoryTitle: string;
    perCategoryDesc: string;
    perCategoryTargetLabel: string;
    dayChartTitle: string;
    dayChartDesc: string;
    tableTitle: string;
    tableDesc: string;
    scalingTitle: string;
    scalingDesc: string;
    scalingBody: string;
    note: string;
  };
  packing: {
    bookingsTitle: string;
    bookingsDesc: string;
    listTitle: string;
    listDesc: string;
    tips: { title?: string; body?: string; items?: TripKv[] } | null;
    beforeYouGo: { title?: string; items?: TripKv[] } | null;
  };
  links: {
    sleepingTitle: string;
    sleepingDesc: string;
    emergencyTitle: string;
    offlineTitle: string;
    offlineBody: string;
    offlineItems: TripKv[];
  };
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends readonly (infer U)[]
    ? readonly U[]
    : T[K] extends null
      ? null
      : T[K] extends object
        ? DeepPartial<T[K]>
        : T[K];
};

export interface TripPack {
  /** Must match the folder name and the registry entry. */
  slug: string;
  name: string;
  friendName?: string;
  tagline?: string;
  /** Y — "Y+1 dates" start here. */
  year: number;
  /** 1 = January. */
  startMonth: number;
  startDay: number;
  /** Optional. Defaults to days.length; set it only to show fewer days than the array holds. */
  dayCount?: number;
  /** N. */
  friends?: number;
  /** N + you travel in total. 0 for an all-friends trip. */
  you?: number;
  /** Named participants are the canonical roster. Legacy packs may omit these and use friends + you. */
  participants?: TripParticipant[];
  /**
   * Who is invited. A different list from the roster, and never a second one of it — see Guest.
   *
   * Nothing in the money reads this. It is here because an invitation is a fact about an event
   * rather than about a party, and because the counts a host wants (coming, waiting, heads to cater
   * for) are derived from it rather than stored beside it.
   */
  guests?: Guest[];
  /**
   * Who is answerable for each area of the event: the role, as it reads, to the participant on it.
   *
   * A role is ONE PERSON and ONE AREA, for the WHOLE event — Sue carries the money, Pete runs the
   * fire — and it is not a committee and not a block owner. A block owner has a pair of hands on one
   * thing; a role is who to ask about an area, and the blocks in that area have their own owners,
   * who may be somebody else. See planner/roles.ts for the fixed list and the escape hatch.
   *
   * The KEY is the role's own text rather than an id, which is what makes one person per role true
   * by construction and lets a person hold several by appearing more than once. The VALUE is a
   * participant id, so renaming somebody does not orphan the area they are on.
   *
   * Engine-level rather than a module's own — like Guest, and for the same reason: a trip can have
   * somebody carrying the money, and it is the MODULE that decides whether it shows them. A role
   * with nobody on it is stored with an empty value in the seed, and reads as the gap the app should
   * say out loud.
   */
  roles?: Record<string, string>;
  /**
   * The committee: who holds each office, and who was coopted for a skill.
   *
   * NOT the same thing as `roles` above, and the difference is the reason this exists: a role is who to ask
   * about an area of the WORK (the fire, the money, the drinks), one person per area, decided by whoever is
   * arranging. A committee is a GOVERNANCE body — chairman, secretary, treasurer — that exists whether or not
   * anybody has been given an area, meets, and can coopt somebody for a skill without handing them a
   * portfolio. A community fundraiser has both: five officers, and thirteen areas of work.
   *
   * Engine-level like Guest and roles, because a committee is a fact about an event rather than a feature of
   * one type; it is the module (or the page) that decides whether it shows. Absent means no committee, which
   * is every event that never had one.
   */
  committee?: {
    /** One entry per office, in the order the committee reads. A seat with nobody on it is an empty string. */
    offices: { key: string; label: string; personId: string }[];
    /** People brought in for what they can do, with no portfolio and no vote recorded here. */
    coopted: { id: string; name: string; skill: string }[];
  };
  /** Marks a roster migrated to the dynamic set model, including a deliberately empty roster. */
  rosterModel?: "sets-v1" | "legacy";
  /**
   * Marks a plan whose `roles` record is the event's own LIST OF AREAS — every area it has, gaps
   * included — rather than only the areas somebody is on.
   *
   * The distinction is what makes a removed area stay removed. A pack written before areas could be
   * edited holds just the roles that were claimed, so its record cannot be read as a list: the eleven
   * nobody took would vanish from the page. Those packs keep the app's whole vocabulary — plus any area
   * of their own that somebody is on — and the marker is set the first time an area is renamed,
   * removed or added.
   */
  rolesModel?: "areas-v1";
  /** Named reusable subsets. Groups may overlap. */
  groups?: TripGroup[];
  /** The current whole-trip set for planning, independent of account/access contacts. */
  party?: ParticipantSet;
  fromCity?: string;
  toCity?: string;
  currency?: TripCurrency;
  stays?: TripStay[];
  budget?: TripBudget;
  weather?: TripKv[];
  emergency?: TripEmergency;
  /** The only required content. */
  days: TripDay[];
  /**
   * Blocks that are not on the plan yet.
   *
   * The tray beside the board: an idea somebody has written down and not placed. A block in here is
   * on no day, so no page shows it and NO FIGURE COUNTS IT — which is the point, and is asserted in
   * the tests, because a tray that quietly cost money would be a total nobody could explain. Moving a
   * block out of the tray is the same operation as moving one between days.
   */
  pool?: TripItem[];
  packing?: TripPackingCategory[];
  bookings?: TripBooking[];
  links?: TripLinkGroup[];
  copy?: DeepPartial<TripCopy>;
  footer?: TripFooter;
  /** Who can read and change this trip. See TripPerson. */
  people?: TripPerson[];
}

/** One entry in the registry. The nav switcher appears once there is more than one. */
export interface TripRegistryEntry {
  slug: string;
  name: string;
  tagline?: string;
  default?: boolean;
}

/**
 * A pack with everything derived from it. Immutable: the prototype exposed `days`, `nights`,
 * `people` and the totals as getters because nothing mutates a pack after it is defined, so
 * computing them once here is the same thing with less machinery.
 */
export interface Trip {
  pack: TripPack;
  slug: string;
  name: string;
  friendName: string;
  tagline: string;

  friends: number;
  you: number;
  people: number;
  participants: TripParticipant[];
  participantIds: string[];

  allDays: TripDay[];
  days: TripDay[];
  /** The tray, as stored. Never counted: nothing in the money reads it. */
  pool: TripItem[];
  dayCount: number;
  totalDays: number;
  nights: number;

  year: number;
  startDate: Date;
  endDate: Date;
  rangeShort: string;

  dateForDay(n: number): Date;
  fmt(d: Date, style?: DateStyle): string;

  symbol: string;
  currencyName: string;
  money(n: number | string | null | undefined): string;

  target: number;
  flightsPerPerson: number;
  bufferPerDay: number;
  categories: TripCategory[];
  catById: Record<string, TripCategory>;
  defaultCat: string;

  dayTotal(day: TripDay): number;
  perPerson: number;
  totalGroup: number;
  perPersonPerDay: number;
  /** Target minus what it costs. Positive means under. */
  underOver: number;

  copy: TripCopy;

  /** Copy with {tokens} substituted. Substituted values are escaped; the template is authored HTML. */
  t(str: string | null | undefined): string;
  ownerLabel(owner?: Owner): string | null;
}
