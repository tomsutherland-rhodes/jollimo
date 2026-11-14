export const CAPABILITIES = [
  { id: "view_event", label: "View event", description: "See the event, people and responsibilities." },
  { id: "edit_event", label: "Edit event details", description: "Title, dates, location and description." },
  { id: "manage_people", label: "Manage people", description: "Invite, remove and reassign organisers." },
  { id: "manage_roles", label: "Manage roles", description: "Create and change role capabilities." },
  { id: "manage_responsibilities", label: "Manage responsibilities", description: "Create and assign work for anyone." },
  { id: "manage_budget", label: "Manage the budget", description: "Add costs, mark them paid and say who paid." },
  { id: "update_own", label: "Update own work", description: "Move a responsibility assigned to them." },
  { id: "comment", label: "Comment", description: "Discuss the event and responsibilities." },
  { id: "export_event", label: "Export event", description: "Download the plan as JSON." },
  { id: "delete_event", label: "Delete event", description: "Owner only. Cannot be delegated." },
] as const;

export type Capability = (typeof CAPABILITIES)[number]["id"];
export type DateMode = "single" | "range";
export type EventStatus = "active" | "archived";
export type ResponsibilityStatus = "open" | "doing" | "done" | "blocked";
export type CostStatus = "planned" | "paid";

/**
 * Five categories, fixed. A budget whose categories are free text is a budget where every total is a guess, and the
 * whole point of this surface is that the totals can be trusted at a glance.
 */
export const COST_CATEGORIES = [
  { id: "venue", label: "Venue", hint: "The room, the hall, the deposit." },
  { id: "food", label: "Food and drink", hint: "Catering, the cake, the bar." },
  { id: "travel", label: "Travel", hint: "Transport, fuel, beds for the night." },
  { id: "extras", label: "Extras", hint: "Decorations, music, the things you forgot." },
  { id: "contingency", label: "Contingency", hint: "Money set aside for what goes wrong." },
] as const;

export type CostCategory = (typeof COST_CATEGORIES)[number]["id"];

/** A line in the budget. Money is kept in pence, because floating point cannot hold £12.30. */
export interface Cost {
  id: string;
  eventId: string;
  title: string;
  category: CostCategory;
  amountPence: number;
  status: CostStatus;
  paidByMemberId: string | null;
  /**
   * WHO THIS COST IS FOR.
   *
   * Empty means everybody on the plan. A list means exactly those people: a flight for one, tube tickets for two, the
   * room for all five. Settle-up divides each line among its own participants, which is the difference between a
   * budget that is right and one that quietly overcharges the people who travelled light.
   */
  shareMemberIds: string[];
  notes: string;
  sortOrder: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
export type MemberStatus = "active" | "invited";

export interface Profile {
  id: string;
  name: string;
  email: string;
  initials: string;
  color: string;
  ink: string;
  timezone: string;
}

export interface EventRole {
  id: string;
  eventId: string;
  name: string;
  description: string;
  color: string;
  capabilities: Capability[];
  isOwner: boolean;
  createdAt: string;
}

export interface EventMember {
  id: string;
  eventId: string;
  profileId: string;
  roleIds: string[];
  primaryRoleId: string;
  status: MemberStatus;
  joinedAt: string;
}

export interface JollimoEvent {
  id: string;
  ownerId: string;
  title: string;
  /** Readable address, /e/<slug>. Assigned once from the title; the uuid keeps working regardless. */
  slug: string;
  summary: string;
  location: string;
  dateMode: DateMode;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  timezone: string;
  accent: string;
  status: EventStatus;
  /** When true, /p/<slug> shows a read-only view to anybody holding the link. */
  publicRead: boolean;
  /** When true, /p/<slug>/dates collects availability against the candidate dates. */
  collectingDates: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Invitation {
  id: string;
  eventId: string;
  email: string;
  roleId: string;
  invitedBy: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface Responsibility {
  id: string;
  eventId: string;
  title: string;
  notes: string;
  assigneeMemberId: string;
  dueDate: string;
  /** When set, the due date is derived: days relative to the plan's start (-14 = two weeks before). */
  dueOffsetDays: number | null;
  status: ResponsibilityStatus;
  sortOrder: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ActivityKind = "event" | "people" | "role" | "responsibility" | "budget";

/**
 * A TASK IS TIME SPENT; A RESPONSIBILITY IS WORK OWED.
 *
 * A responsibility has no time and does not need one ("book the room"). A task is a piece of a day: it starts,
 * it ends, and somebody is on it. A task may come from a responsibility (responsibilityId), which is how the
 * work owed becomes time set aside.
 *
 * Times are ISO instants. The event carries the timezone, so a day that gains or loses an hour is the
 * database's problem rather than a string's.
 */
export type TaskStatus = "planned" | "doing" | "done" | "skipped";

export interface Task {
  id: string;
  eventId: string;
  responsibilityId: string | null;
  /** Never empty: there is no such thing as an unowned task. */
  ownerMemberId: string;
  title: string;
  notes: string;
  startsAt: string;
  endsAt: string;
  kind: string;
  status: TaskStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  eventId: string;
  actorId: string;
  message: string;
  kind: ActivityKind;
  createdAt: string;
}

export interface AppState {
  guests: Guest[];
  dateOptions: DateOption[];
  dateVotes: DateVote[];
  inviteLinks: InviteLink[];
  costs: Cost[];
  settlements: Settlement[];
  version: 1;
  currentProfileId: string;
  profiles: Profile[];
  events: JollimoEvent[];
  roles: EventRole[];
  members: EventMember[];
  responsibilities: Responsibility[];
  tasks: Task[];
  invitations: Invitation[];
  activities: Activity[];
}

export const RESPONSIBILITY_LABELS: Record<ResponsibilityStatus, string> = {
  open: "Open",
  doing: "In progress",
  done: "Done",
  blocked: "Blocked",
};

export const TASK_LABELS: Record<TaskStatus, string> = {
  planned: "Planned",
  doing: "Under way",
  done: "Done",
  skipped: "Skipped",
};

export const ACCENTS = [
  "#4F5F32", // olive
  "#B4703A", // ochre
  "#A94F33", // terracotta
  "#3F6B7A", // slate blue
  "#6B5A7E", // plum
  "#4C7A5A", // green
  "#8A6A1F", // brass
  "#2E3920", // deep olive
] as const;
export const ROLE_COLORS = ["#4F5F32", "#7D8F5B", "#C08A3E", "#A94F33", "#B47B5A", "#697A4A", "#2E3920", "#8A6A4B"] as const;
/** A guest is not a user: no profile, no access, just a line on the list the organisers keep. */
export type GuestStatus = "invited" | "confirmed" | "declined" | "maybe";

export interface Guest {
  id: string;
  eventId: string;
  name: string;
  email: string;
  status: GuestStatus;
  /** Heads represented by this line: a family of four is one line, four people. */
  partySize: number;
  /** The RSVP link credential: /r/<token>. A uuid, unguessable, and the only thing a guest needs. */
  token: string;
  dietary: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const GUEST_LABELS: Record<GuestStatus, string> = {
  invited: "Invited",
  confirmed: "Coming",
  declined: "Can’t",
  maybe: "Maybe",
};

// ---------------------------------------------------------------------------
// Finding the date.
// ---------------------------------------------------------------------------

export interface DateOption {
  id: string;
  eventId: string;
  startsOn: string;
  endsOn: string;
  note: string;
  createdAt: string;
}

export type DateAnswer = "yes" | "maybe" | "no";

export interface DateVote {
  id: string;
  optionId: string;
  voter: string;
  name: string;
  answer: DateAnswer;
  createdAt: string;
}

export const DATE_ANSWER_LABELS: Record<DateAnswer, string> = {
  yes: "Can do",
  maybe: "Maybe",
  no: "Can’t",
};

/**
 * A payment between two organisers, recorded so the ledger can be closed.
 *
 * Not a transfer: Jollimo never moves money. This is the note that says Jon paid Elle the £473.20, so the app can stop
 * telling him he still owes it.
 */
export interface Settlement {
  id: string;
  eventId: string;
  fromMemberId: string;
  toMemberId: string;
  amountPence: number;
  note: string;
  settledAt: string;
  createdBy: string;
  createdAt: string;
}

/** A link that grants a role when opened. The token is the credential; revocation is immediate. */
export interface InviteLink {
  id: string;
  eventId: string;
  roleId: string;
  token: string;
  revokedAt: string | null;
  createdAt: string;
}