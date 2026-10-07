// The things Jollimo stores. One event, what belongs to it, and what sits around it.

export const SEAT_KEYS = [
  "chair",
  "secretary",
  "treasurer",
  "safety",
  "ops",
  "comms",
  "catering",
  "programme",
  "sponsorship",
  "volunteers",
] as const;
/** One of Jollimo's ten roles: the seats every event starts with. */
export type CoreSeatKey = (typeof SEAT_KEYS)[number];

/**
 * A role on one event. One of Jollimo's ten, or one this committee made up.
 *
 * Jollimo's ten are functions — treasurer, safety, programme — and a committee often means a person:
 * Daniel does the money and the tickets. A seat of their own is blank on purpose: a name they chose,
 * a line under it, a brief they wrote, and none of Jollimo's jobs underneath it. The key is plain
 * text, so nothing about one needs a change in the database. See addSeat in app/e/[id]/actions.ts.
 *
 * The union with `string` is deliberate rather than `= string`: the ten keep their autocomplete and
 * a typo in one of them is still only caught by the lookups in lib/seats.ts, which fall back to the
 * seat row and then to nothing rather than to a crash.
 */
export type SeatKey = CoreSeatKey | (string & {});

export const SEAT_MODES = ["in_house", "outsourced", "off"] as const;
export type SeatMode = (typeof SEAT_MODES)[number];

export const CORE_SEATS: SeatKey[] = [
  "chair",
  "secretary",
  "treasurer",
  "safety",
  "ops",
  "comms",
  "catering",
  "programme",
];

export const STAGES = ["start", "plan", "money", "people", "invite", "day", "after"] as const;
export type Stage = (typeof STAGES)[number];

export const EVENT_TYPE_KEYS = [
  "birthday",
  "braai",
  "fundraiser",
  "reunion",
  "wedding",
  "competition",
  "trip",
  "conference",
  "show",
  "corporate",
  "festival",
  "market",
  "gala",
  "funrun",
  "retreat",
  "openday",
  "anniversary",
  "babyshower",
] as const;
export type EventTypeKey = (typeof EVENT_TYPE_KEYS)[number];

export const CURRENCIES = ["SGD", "ZAR", "CNY", "USD", "GBP", "EUR", "AUD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export type TrialState = "trial" | "paid" | "read_only";

export interface Account {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean; // may open /admin. Sees metadata about every event, never their content.
  stripeCustomerId: string | null;
  stripePaymentMethodId: string | null;
  /** The organiser's own Stripe account, where ticket money lands. See lib/connect.ts. */
  stripeAccountId: string | null;
  stripeChargesEnabled: boolean;
  stripePayoutsEnabled: boolean;
  createdAt: string;
}

export interface Event {
  id: string;
  accountId: string;
  name: string;
  type: EventTypeKey;
  date: string; // YYYY-MM-DD
  /** The last day, when it runs over more than one. Absent or null for the usual one-day event.
   *  Optional so that writing an event never depends on the column being there. See stamp.ts. */
  endDate?: string | null;
  place: string;
  headcount: number;
  purpose: string; // what it is for, in one sentence. Goes on the public page and the report
  target: number | null; // money to raise, if there is a target
  currency: Currency;
  rsvpBy: string | null; // YYYY-MM-DD. The date guests are asked to reply by. Not every event sets one.
  startTime: string | null; // "18:30". When the day actually starts, which is not always midnight.
  hotWeather: boolean;
  comped: boolean; // the fee is waived for this event, by a code Tom gave out
  icon: string; // one emoji, picked by Joe, or the type's own
  header: string; // "preset:<key>" for a ready-made header, or the URL of a photo
  headerFocus: number; // 0-100, vertical focus point for the photo crop. 50 = center.
  trialState: TrialState;
  isLive: boolean;
  /** True when this committee has turned tickets off. Off means the ticket page, the public shop and
   *  every link to them go, and beginOrder refuses: a shop that still takes money behind a hidden
   *  page is worse than no switch at all. Tickets already sold are untouched, so the door still
   *  works. Absent or null is on, which is every event that has never asked. See migration 0026. */
  ticketingOff?: boolean | null;
  closedAt: string | null;
  publicToken: string;
  /** What this event calls the people running it. Null means Jollimo's own words, "the committee".
   *  Arrived after the first events, so a row without it is simply unnamed. See migration 0022. */
  committeeName?: string | null;
  /** What this committee calls the running order. Null means Jollimo's words for it, "Running order".
   *  See migration 0030 and orderTitle in lib/order.ts. */
  runningOrderName?: string | null;
  /** The parts of the running order, in the order they happen. Null means Jollimo's three: Setup, The
   *  event, Pack down. See migration 0030 and sectionsFor in lib/order.ts. */
  runningOrderSections?: OrderSection[] | null;
  /** The committee calendar's address, for subscribing in Google, Outlook or Apple. Null on
   *  anything stamped before calendars existed, and made on the first press. */
  calendarToken: string | null;
  createdAt: string;
}

export interface Seat {
  id: string;
  eventId: string;
  key: SeatKey;
  personIds: string[];
  mode: SeatMode;
  name: string | null; // per-event seat name override; null means use the global name
  /** The one line under this role's name on this event, in the committee's words. Null means
   *  Jollimo's line for the role. See migration 0024. */
  short?: string | null;
  /** What this role is for on this event, in the committee's own words. Null means Jollimo's brief
   *  for the role. Arrived after the first events, so a row without it simply has not been written.
   *  See migration 0023. */
  brief?: string | null;
  /** For a role the committee made up: which one of Jollimo's ten it is standing in for. "Daniel
   *  does the money and the tickets" is the treasurer's job with a person's name on it, so this is
   *  what lets the money seat be called Daniel and still carry the treasurer's jobs and brief.
   *  Absent or null means a role with nothing of Jollimo's behind it. See migration 0028. */
  basedOn?: CoreSeatKey | null;
  createdAt: string;
}

// What kind of record a person is on an event, as opposed to which role they hold.
// The UI calls the latter "role", so this one is a Kind to keep the words apart.
// The field is still `role` — that is the column name. Only the type is renamed.
export type PersonKind = "seat" | "supplier" | "helper";

export interface Person {
  /** Set when this person can run the whole event rather than only their own role: the roles, the
   *  event's own details, who is on it. The two things that spend the owner's money stay the
   *  owner's. False or absent means an ordinary seat holder. See migration 0025. */
  isAdmin?: boolean;
  id: string;
  eventId: string;
  name: string;
  email: string;
  phone: string;
  role: PersonKind;
  userId: string | null;
  token: string;
  createdAt: string;
}

export type StepSource = "template" | "meeting" | "hand" | "catalogue";

export interface Step {
  id: string;
  eventId: string;
  seatKey: SeatKey;
  stage: Stage;
  title: string;
  note: string;
  dueDay: number; // days before the event. 0 is the day. Negative is after.
  done: boolean;
  doneAt: string | null;
  doneByUserId: string | null; // who ticked it. null while open, and for anything done before this was tracked.
  source: StepSource;
  /** The template's stable slug, so the code can find this step again after its wording is
   *  changed. Null for steps written by hand and for anything stamped before keys existed. */
  stepKey: string | null;
  link: string | null; // a page on the site that does this step
  decision: string; // for steps that are decisions, what was decided
  /** Set when the committee decided not to do a job Jollimo suggested. It leaves every page the
   *  way a deleted step would, but it is still here: it can be put back, and Jollimo can notice
   *  what this committee always drops. Steps you wrote yourself are deleted outright instead.
   *  Optional, because it arrived after the first events and a row without it is simply not
   *  dropped. See migration 0021. */
  droppedAt?: string | null;
  createdAt: string;
}

export type MoneyDirection = "out" | "in";

export interface MoneyLine {
  id: string;
  eventId: string;
  seatKey: SeatKey;
  title: string;
  direction: MoneyDirection;
  budget: number;
  promised: number;
  spent: number;
  received: number;
  isFee: boolean;
  isSpare: boolean;
  /** The currency this amount is actually in. Absent or null means the event's own, which is every
   *  line that existed before a committee could hold two: yuan spent on the venue, Singapore dollars
   *  taken for the tickets. Nothing is ever converted and two currencies are never added together.
   *  See migration 0029 and moneyByCurrency in lib/money.ts. */
  currency?: Currency | null;
  /** Which activity this money is for, if it is for one. An activity's breakaway budget lives here
   *  rather than on the activity itself, so that it counts in the totals, appears in the report and
   *  needs no second number kept in step. See migration 0031. */
  activityId?: string | null;
  createdAt: string;
}

export interface Promise_ {
  who: string;
  what: string;
  stepId: string | null;
}

export interface Meeting {
  id: string;
  eventId: string;
  date: string;
  title: string;
  agenda: string[];
  minutes: string;
  promises: Promise_[];
  createdAt: string;
}

export interface Guest {
  id: string;
  eventId: string;
  name: string;
  email: string;
  partySize: number;
  invitedAt: string | null;
  repliedAt: string | null;
  coming: boolean | null;
  note: string;
  paid: boolean;
  arrivedAt: string | null;
  token: string;
  createdAt: string;
}

export type SupplierKind = "supplier" | "sponsor";

export interface Supplier {
  id: string;
  eventId: string;
  seatKey: SeatKey;
  kind: SupplierKind;
  name: string;
  email: string;
  forWhat: string;
  briefText: string;
  briefSentAt: string | null;
  replyText: string;
  repliedAt: string | null;
  quote: number | null;
  chosen: boolean;
  token: string;
  createdAt: string;
}

/** Jollimo's own three parts of a day, which is the vocabulary the templates are written in. A
 *  committee can rename them and add more, so what a line carries is a section key (a string), not
 *  this. This stays because the knowledge is written in it. */
export type Phase = "setup" | "main" | "packdown";

/**
 * One part of a running order: "Setup", "The event", "Pack down", or whatever this committee calls
 * the parts of its day, and however many of them there are.
 *
 * Stored on the event rather than fixed in the code, because a braai has no pack down and a show over
 * three nights has a different middle part each night. Jollimo's three are where every event starts.
 */
export interface OrderSection {
  /** What the lines point at. Jollimo's three keep their own keys, so a line stamped before this
   *  existed still lands in the right part. */
  key: string;
  /** What this committee calls it. */
  name: string;
  /** Whether guests see the lines in it: the event itself, and not the setting up. */
  guests: boolean;
}

export interface RunningOrderItem {
  id: string;
  eventId: string;
  time: string; // HH:MM
  what: string;
  who: string;
  /** Which part of the day this line is in. Jollimo's three are setup, main and packdown, which is
   *  what every stamped line carries; a committee can rename those parts and add more, so this is the
   *  section's key rather than a fixed list. See sectionsFor in lib/order.ts. */
  phase: string;
  sortKey: number;
  /** Which day of an event that runs over more than one it is on, counting from one. Absent or null
   *  means the first day, which is what every line stamped before this existed is. See migration
   *  0027 and lib/order.ts. */
  day?: number | null;
  /** What this activity involves, in the organiser's words. Its identity beyond the four words that
   *  fit on the row. See migration 0031. */
  note?: string | null;
  /** Where it happens: the coach, the vineyard, the far beach. See migration 0031. */
  place?: string | null;
  /** True when travellers choose this one. Absent or false means everybody who is coming is in, which
   *  is right for the coach and the group dinner and wrong for the wine tasting. See migration 0031. */
  signup?: boolean | null;
  /** The traveller rows who said yes to an optional activity, by id, the same shape as
   *  seats.person_ids. Only meaningful when signup is true; for everything else everybody is in. */
  goingIds?: string[] | null;
  createdAt: string;
}

export type ShoppingSource = "rule" | "hand";

export interface ShoppingLine {
  id: string;
  eventId: string;
  seatKey: SeatKey;
  item: string;
  quantity: number;
  unit: string;
  source: ShoppingSource;
  bought: boolean;
  isSpare: boolean;
  createdAt: string;
}

export interface PlanB {
  id: string;
  eventId: string;
  seatKey: SeatKey;
  problem: string;
  spare: string;
  planB: string;
  ready: boolean;
  createdAt: string;
}

export type MessageKind = "invite" | "brief" | "reminder" | "thankyou" | "reply" | "seat" | "chat" | "other";
export type MessageStatus = "logged" | "sent" | "failed" | "bounced";

export interface Message {
  id: string;
  eventId: string;
  kind: MessageKind;
  direction: "out" | "in";
  toName: string;
  toEmail: string;
  subject: string;
  body: string;
  link: string | null;
  status: MessageStatus;
  providerId: string | null; // the id Resend gave us, so a bounce webhook can find this row
  createdAt: string;
}

// The committee chat. One room per event.
//
// Only the account id is written down. The name and the role are worked out when the page is
// drawn, exactly as steps.done_by_user_id is, so nothing goes stale when someone is renamed or
// moves to another seat.
export interface ChatMessage {
  id: string;
  eventId: string;
  authorUserId: string;
  body: string;
  createdAt: string;
}

/** When one person last looked at the room. One row each, made the first time they open it. */
export interface ChatRead {
  id: string;
  eventId: string;
  userId: string;
  lastReadAt: string;
}

export type FeeStatus = "agreed" | "charged" | "failed" | "waived";

export interface Fee {
  id: string;
  eventId: string;
  amount: number; // in the fee currency
  currency: "SGD";
  agreedAt: string;
  chargedAt: string | null;
  status: FeeStatus;
  stripePaymentIntentId: string | null;
  failure: string | null;
  createdAt: string;
}

// One person's answer to "what are you doing this week", for a single step.
//
// This is a deliberate both-ways answer, not just a shortlist. Picked true means this
// step is in my three. Picked false means I looked at it and I do not want it this
// week. Without the false, taking something out would just let the due-date sort put
// it straight back, and there would be no way to ever edit the list.
export interface WeeklyChoice {
  id: string;
  eventId: string;
  stepId: string;
  userId: string;
  picked: boolean;
  position: number;
  createdAt: string;
}

export type TicketOrderStatus = "pending" | "paid" | "refunded" | "cancelled";

export interface TicketTier {
  id: string;
  eventId: string;
  name: string;
  description: string;
  price: number;
  quantity: number; // 0 = unlimited
  perPersonLimit: number; // 0 = no limit
  sortOrder: number;
  /** The currency this ticket is sold in. Absent or null means the event's own. A yuan event can sell
   *  a ticket in Singapore dollars, which is the only card currency this platform can charge, while
   *  its budget stays in yuan. See migration 0029. */
  currency?: Currency | null;
  createdAt: string;
}

export interface TicketOrderLine {
  tierId: string;
  quantity: number;
  /** What it cost at the time. Copied, so changing a price tomorrow cannot rewrite a past sale. */
  price: number;
}

export interface TicketOrder {
  id: string;
  eventId: string;
  guestId: string | null;
  email: string;
  total: number;
  status: TicketOrderStatus;
  /** What was ordered, kept because the tickets are issued in a later request. */
  lines: TicketOrderLine[];
  /** The currency the guest was actually charged in, when it is not the event's own. A receipt has to
   *  keep saying what it said, whatever the event's currency is later set to. See migration 0029. */
  currency?: Currency | null;
  /** The Checkout session the guest is paying in, while the order is pending. */
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface Ticket {
  id: string;
  eventId: string;
  orderId: string;
  tierId: string;
  guestId: string | null;
  name: string;
  email: string;
  qrToken: string;
  checkedIn: boolean;
  checkedInAt: string | null;
  createdAt: string;
}

export interface Tables {
  accounts: Account;
  events: Event;
  seats: Seat;
  people: Person;
  steps: Step;
  money_lines: MoneyLine;
  meetings: Meeting;
  guests: Guest;
  suppliers: Supplier;
  running_order: RunningOrderItem;
  shopping_lines: ShoppingLine;
  plan_b: PlanB;
  messages: Message;
  chat_messages: ChatMessage;
  chat_reads: ChatRead;
  fees: Fee;
  weekly_choices: WeeklyChoice;
  ticket_tiers: TicketTier;
  ticket_orders: TicketOrder;
  tickets: Ticket;
}

export type TableName = keyof Tables;
