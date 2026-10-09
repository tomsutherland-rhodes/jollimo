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
  /** Marks a roster migrated to the dynamic set model, including a deliberately empty roster. */
  rosterModel?: "sets-v1" | "legacy";
  /** Named reusable subsets. Groups may overlap. */
  groups?: TripGroup[];
  /** The current whole-trip set for planning, independent of account/access contacts. */
  party?: ParticipantSet;
  /**
   * The participant ids that have agreed to the plan, on The Plan.
   *
   * The itinerary publishes when everybody named on the roster has agreed — and a plan that names
   * nobody has nobody to ask, so it is settled the moment it exists. Agreement is matched by the
   * email on a roster row, which makes it the person's own press: nobody agrees for somebody else.
   *
   * An agreement OUTLIVES the version of the plan it was given to. Moving a block or repricing a day
   * does not ask anybody again: a plan is agreed in spirit, and a gate that re-opened on every drag
   * would be a gate nobody could pass. What does re-open it is a person who has not agreed — putting
   * somebody new on the roster holds the itinerary until they press too, which is the same rule read
   * the other way round. And an agreement goes back with the person it belonged to: taking somebody
   * off the roster takes it with them.
   */
  agreed?: string[];
  /**
   * Who gave each agreement: the person, or somebody holding their press link.
   *
   * Same distinction as BlockAnswer.by, and for the same reason — a plan that says "everybody has
   * agreed" should be able to say which of them agreed through somebody else. Absent means self, which
   * is what every agreement given before this existed was.
   */
  agreedBy?: Record<string, "self" | "proxy">;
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
