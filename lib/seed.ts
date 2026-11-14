import { ALL_CAPABILITIES } from "./permissions";
import type {
  Activity,
  AppState,
  Capability,
  Cost,
  EventMember,
  EventRole,
  Guest,
  Invitation,
  JollimoEvent,
  Profile,
  Responsibility,
  ResponsibilityStatus,
  Task,
  TaskStatus,
} from "./types";

const T = "2026-10-31T08:00:00.000Z";

const invitations: Invitation[] = [
  {
    id: "i-friends-alex",
    eventId: "friends",
    email: "alex@example.com",
    roleId: "r-friends-drinks",
    invitedBy: "p-maya",
    expiresAt: "2030-11-01T00:00:00.000Z",
    acceptedAt: null,
    revokedAt: null,
    createdAt: "2026-10-30T18:00:00.000Z",
  },
];

const profiles: Profile[] = [
  { id: "p-maya", name: "Maya Chen", email: "maya@example.com", initials: "MC", color: "#E4EAD8", ink: "#3B4727", timezone: "Europe/London" },
  { id: "p-jon", name: "Jon Shah", email: "jon@example.com", initials: "JS", color: "#E9DFC9", ink: "#5C4A25", timezone: "Europe/London" },
  { id: "p-ravi", name: "Ravi Kapoor", email: "ravi@example.com", initials: "RK", color: "#DCE3CC", ink: "#3B4727", timezone: "Europe/London" },
  { id: "p-elle", name: "Elle Laurent", email: "elle@example.com", initials: "EL", color: "#F0E3D2", ink: "#7A4A2F", timezone: "Europe/Lisbon" },
  { id: "p-priya", name: "Priya Rao", email: "priya@example.com", initials: "PR", color: "#E7EBDF", ink: "#58623F", timezone: "Asia/Singapore" },
  { id: "p-toni", name: "Toni Nguyen", email: "toni@example.com", initials: "TN", color: "#F1E8D5", ink: "#6A5331", timezone: "Europe/London" },
  { id: "p-sam", name: "Sam Patel", email: "sam@example.com", initials: "SP", color: "#E4EAD8", ink: "#3B4727", timezone: "Europe/London" },
];

const events: JollimoEvent[] = [
  {
    id: "mums", slug: "mums-70th", ownerId: "p-maya", title: "Mum’s 70th", summary: "A long lunch, a short speech, and as many old photos as we can find.",
    location: "The Garden Room, Hampstead", dateMode: "single", startDate: "2026-11-07", endDate: "2026-11-07",
    startTime: "12:30", endTime: "17:00", allDay: true, timezone: "Europe/London", accent: "#B4703A", status: "active", publicRead: false, collectingDates: false,
    createdAt: "2026-10-12T09:00:00.000Z", updatedAt: T,
  },
  {
    id: "lisbon", slug: "lisbon-long-weekend", ownerId: "p-elle", title: "Lisbon long weekend", summary: "Four days, three organisers, one very long list of pastries.",
    location: "Alfama, Lisbon", dateMode: "range", startDate: "2026-11-13", endDate: "2026-11-16",
    startTime: "18:00", endTime: "11:00", allDay: true, timezone: "Europe/Lisbon", accent: "#4F5F32", status: "active", publicRead: false, collectingDates: false,
    createdAt: "2026-10-18T14:20:00.000Z", updatedAt: "2026-10-30T16:12:00.000Z",
  },
  {
    id: "friends", slug: "friendsgiving", ownerId: "p-maya", title: "Friendsgiving", summary: "The table is the plan. Everything else is negotiable.",
    location: "Maya’s flat, Peckham", dateMode: "single", startDate: "2026-11-26", endDate: "2026-11-26",
    startTime: "16:00", endTime: "23:30", allDay: false, timezone: "Europe/London", accent: "#3F6B7A", status: "active", publicRead: false, collectingDates: false,
    createdAt: "2026-10-20T10:00:00.000Z", updatedAt: "2026-10-30T20:05:00.000Z",
  },
  {
    id: "move", slug: "studio-move", ownerId: "p-jon", title: "Studio move", summary: "Three days, one van, a lot of archive boxes.",
    location: "Studio 4, Hackney", dateMode: "range", startDate: "2026-12-04", endDate: "2026-12-06",
    startTime: "08:00", endTime: "18:00", allDay: true, timezone: "Europe/London", accent: "#7D8F5B", status: "active", publicRead: false, collectingDates: false,
    createdAt: "2026-10-23T08:40:00.000Z", updatedAt: "2026-10-29T11:00:00.000Z",
  },
  {
    id: "halloween", slug: "halloween", ownerId: "p-maya", title: "Halloween drinks", summary: "Low effort, high atmosphere. Costume optional.",
    location: "The Carpenter’s Arms", dateMode: "single", startDate: "2026-10-31", endDate: "2026-10-31",
    startTime: "19:30", endTime: "23:30", allDay: false, timezone: "Europe/London", accent: "#8A6A4B", status: "active", publicRead: false, collectingDates: false,
    createdAt: "2026-10-27T18:00:00.000Z", updatedAt: "2026-10-31T07:10:00.000Z",
  },
];

function role(
  id: string,
  eventId: string,
  name: string,
  color: string,
  capabilities: Capability[],
  description: string,
  isOwner = false,
): EventRole {
  return { id, eventId, name, color, capabilities, description, isOwner, createdAt: T };
}

function ownerRole(eventId: string): EventRole {
  return role(`r-${eventId}-owner`, eventId, "Owner", "#3B4727", ALL_CAPABILITIES, "Accountable for the event, access and billing.", true);
}

// A dinner has guests, not organisers. These exist so the demo shows a real list rather than an empty tab.
const guests: Guest[] = [
  { id: "g-1", token: "11111111-1111-4111-8111-111111111111", eventId: "mums", name: "Aunt Rosemary", email: "", status: "confirmed", partySize: 2, dietary: "No shellfish", notes: "Needs a lift from the station", createdAt: T, updatedAt: T },
  { id: "g-2", token: "22222222-2222-4222-8222-222222222222", eventId: "mums", name: "The Hendersons", email: "", status: "confirmed", partySize: 4, dietary: "One vegetarian", notes: "", createdAt: T, updatedAt: T },
  { id: "g-3", token: "33333333-3333-4333-8333-333333333333", eventId: "mums", name: "Uncle Peter", email: "", status: "declined", partySize: 1, dietary: "", notes: "Away that week", createdAt: T, updatedAt: T },
  { id: "g-4", token: "44444444-4444-4444-8444-444444444444", eventId: "mums", name: "Cousin Bea", email: "", status: "invited", partySize: 2, dietary: "", notes: "", createdAt: T, updatedAt: T },
  { id: "g-5", token: "55555555-5555-4555-8555-555555555555", eventId: "friends", name: "Sam", email: "", status: "confirmed", partySize: 1, dietary: "Vegan", notes: "", createdAt: T, updatedAt: T },
  { id: "g-6", token: "66666666-6666-4666-8666-666666666666", eventId: "friends", name: "The Okafors", email: "", status: "maybe", partySize: 3, dietary: "", notes: "", createdAt: T, updatedAt: T },
];

const roles: EventRole[] = [
  ownerRole("mums"),
  role("r-mums-host", "mums", "Host", "#C08A3E", ["view_event", "edit_event", "manage_people", "manage_responsibilities", "comment"], "Runs the room and keeps the day moving."),
  role("r-mums-catering", "mums", "Catering lead", "#4F5F32", ["view_event", "manage_responsibilities", "update_own", "comment"], "Owns the menu, dietary notes and service timing."),
  role("r-mums-music", "mums", "Music & room", "#7D8F5B", ["view_event", "update_own", "comment"], "Sound, seating and the small details."),
  role("r-mums-guest", "mums", "Guest list", "#8A6A4B", ["view_event", "update_own", "comment"], "Names, addresses and the final count."),
  role("r-mums-transport", "mums", "Transport", "#B47B5A", ["view_event", "update_own", "comment"], "Taxis, trains and accessibility."),

  ownerRole("lisbon"),
  role("r-lisbon-planner", "lisbon", "Co-planner", "#C08A3E", ["view_event", "edit_event", "manage_responsibilities", "comment"], "Shares the shape of the trip."),
  role("r-lisbon-flights", "lisbon", "Flights & stay", "#4F5F32", ["view_event", "update_own", "comment"], "Travel, beds and the practical bits."),
  role("r-lisbon-food", "lisbon", "Food map", "#B47B5A", ["view_event", "update_own", "comment"], "Restaurants, markets and reservations."),

  ownerRole("friends"),
  role("r-friends-host", "friends", "Host", "#C08A3E", ["view_event", "edit_event", "manage_people", "manage_responsibilities", "comment"], "Hosts the evening and holds the plan."),
  role("r-friends-kitchen", "friends", "Kitchen", "#4F5F32", ["view_event", "manage_responsibilities", "update_own", "comment"], "The oven, the timing and the gravy."),
  role("r-friends-table", "friends", "Table", "#7D8F5B", ["view_event", "update_own", "comment"], "Seating, plates and the long table."),
  role("r-friends-playlist", "friends", "Playlist", "#8A6A4B", ["view_event", "update_own", "comment"], "Music for the room, not the algorithm."),
  role("r-friends-drinks", "friends", "Drinks", "#B47B5A", ["view_event", "update_own", "comment"], "Wine, soft things and ice."),
  role("r-friends-cleanup", "friends", "Clean-up", "#697A4A", ["view_event", "update_own", "comment"], "The quiet heroes of the evening."),

  ownerRole("move"),
  role("r-move-lead", "move", "Move lead", "#C08A3E", ["view_event", "edit_event", "manage_people", "manage_responsibilities", "comment"], "Keeps the move on schedule."),
  role("r-move-van", "move", "Van & muscle", "#4F5F32", ["view_event", "update_own", "comment"], "The van, the lifting and the route."),
  role("r-move-helper", "move", "Helper", "#7D8F5B", ["view_event", "update_own", "comment"], "Extra hands for the heavy bits."),

  ownerRole("halloween"),
  role("r-halloween-host", "halloween", "Host", "#C08A3E", ["view_event", "edit_event", "manage_people", "manage_responsibilities", "comment"], "Holds the room and the guest list."),
  role("r-halloween-drinks", "halloween", "Drinks", "#4F5F32", ["view_event", "update_own", "comment"], "Keeps the glasses full."),
];

function member(eventId: string, id: string, profileId: string, roleIds: string[], primaryRoleId: string): EventMember {
  return { id, eventId, profileId, roleIds, primaryRoleId, status: "active", joinedAt: T };
}

const members: EventMember[] = [
  member("mums", "m-mums-maya", "p-maya", ["r-mums-owner"], "r-mums-owner"),
  member("mums", "m-mums-jon", "p-jon", ["r-mums-catering"], "r-mums-catering"),
  member("mums", "m-mums-ravi", "p-ravi", ["r-mums-music"], "r-mums-music"),
  member("mums", "m-mums-elle", "p-elle", ["r-mums-guest"], "r-mums-guest"),
  member("mums", "m-mums-priya", "p-priya", ["r-mums-transport", "r-mums-host"], "r-mums-transport"),

  member("lisbon", "m-lisbon-elle", "p-elle", ["r-lisbon-owner"], "r-lisbon-owner"),
  member("lisbon", "m-lisbon-maya", "p-maya", ["r-lisbon-planner", "r-lisbon-food"], "r-lisbon-planner"),
  member("lisbon", "m-lisbon-jon", "p-jon", ["r-lisbon-flights"], "r-lisbon-flights"),

  member("friends", "m-friends-maya", "p-maya", ["r-friends-owner", "r-friends-host"], "r-friends-owner"),
  member("friends", "m-friends-jon", "p-jon", ["r-friends-kitchen"], "r-friends-kitchen"),
  member("friends", "m-friends-elle", "p-elle", ["r-friends-table"], "r-friends-table"),
  member("friends", "m-friends-sam", "p-sam", ["r-friends-playlist"], "r-friends-playlist"),
  member("friends", "m-friends-ravi", "p-ravi", ["r-friends-drinks"], "r-friends-drinks"),
  member("friends", "m-friends-toni", "p-toni", ["r-friends-cleanup"], "r-friends-cleanup"),

  member("move", "m-move-jon", "p-jon", ["r-move-owner", "r-move-lead"], "r-move-owner"),
  member("move", "m-move-toni", "p-toni", ["r-move-van"], "r-move-van"),
  member("move", "m-move-maya", "p-maya", ["r-move-helper"], "r-move-helper"),

  member("halloween", "m-halloween-maya", "p-maya", ["r-halloween-owner"], "r-halloween-owner"),
  member("halloween", "m-halloween-priya", "p-priya", ["r-halloween-host"], "r-halloween-host"),
  member("halloween", "m-halloween-ravi", "p-ravi", ["r-halloween-drinks"], "r-halloween-drinks"),
];

/**
 * THE DEMO'S BUDGET.
 *
 * Deliberately not round numbers: £1,850 for the room, £420 for catering, £96 for printing, and £250 set aside. It gives
 * the panel something to total, something to mark paid, and a settle-up with an actual figure in it.
 */
function demoCosts(): Cost[] {
  const stamp = new Date().toISOString();
  const rows: { title: string; category: Cost["category"]; amount: number; paidBy: string | null; share: string[] }[] = [
    { title: "The room and the deposit", category: "venue", amount: 185000, paidBy: "m-mums-elle", share: [] },
    { title: "Catering for the day", category: "food", amount: 42000, paidBy: "m-mums-elle", share: [] },
    { title: "Invitations and printing", category: "extras", amount: 9600, paidBy: "m-mums-maya", share: [] },
    { title: "The cake", category: "food", amount: 8500, paidBy: null, share: [] },
    { title: "Contingency", category: "contingency", amount: 25000, paidBy: null, share: [] },
    // The trip problem, in the demo: Jon flies, Ravi and Priya take the tube, and nobody pays for somebody else's seat.
    { title: "Jon's flight", category: "travel", amount: 18000, paidBy: "m-mums-jon", share: ["m-mums-jon"] },
    { title: "Tube tickets", category: "travel", amount: 1200, paidBy: "m-mums-ravi", share: ["m-mums-ravi", "m-mums-priya"] },
  ];
  return rows.map((row, index) => ({
    id: `cost-${index + 1}`,
    eventId: "mums",
    title: row.title,
    category: row.category,
    amountPence: row.amount,
    status: row.paidBy ? "paid" : "planned",
    paidByMemberId: row.paidBy,
    shareMemberIds: row.share,
    notes: "",
    sortOrder: index,
    createdBy: "p-maya",
    createdAt: stamp,
    updatedAt: stamp,
  }));
}

function task(
  eventId: string,
  id: string,
  title: string,
  assigneeMemberId: string,
  dueDate: string,
  status: ResponsibilityStatus,
  notes = "",
  sortOrder = 0,
): Responsibility {
  return {
    id, eventId, title, notes, assigneeMemberId, dueDate, dueOffsetDays: null, status, sortOrder,
    createdBy: "p-maya", createdAt: T, updatedAt: T,
  };
}

const responsibilities: Responsibility[] = [
  task("mums", "t-mums-room", "Confirm the room", "m-mums-maya", "2026-10-31", "doing", "Ask about the step-free entrance.", 1),
  task("mums", "t-mums-cake", "Order the cake", "m-mums-jon", "2026-11-02", "done", "Lemon and elderflower. No fondant.", 2),
  task("mums", "t-mums-address", "Send the address", "m-mums-ravi", "2026-11-03", "open", "Add the parking note too.", 3),
  task("mums", "t-mums-playlist", "Make the playlist", "m-mums-ravi", "2026-11-05", "open", "Start with her favourites, not ours.", 4),
  task("mums", "t-mums-photos", "Collect the old photos", "m-mums-elle", "2026-11-04", "doing", "Ask Auntie Lin for the box upstairs.", 5),
  task("mums", "t-mums-taxi", "Book the taxis", "m-mums-priya", "2026-11-06", "open", "Two cars, 12:15 pickup.", 6),

  task("lisbon", "t-lisbon-restaurant", "Book the restaurant", "m-lisbon-elle", "2026-11-08", "doing", "Friday, 20:30, six people.", 1),
  task("lisbon", "t-lisbon-flights", "Share the flight times", "m-lisbon-jon", "2026-11-01", "done", "All on the same outbound.", 2),
  task("lisbon", "t-lisbon-food", "Make a food map", "m-lisbon-maya", "2026-11-10", "open", "Three pastries minimum.", 3),
  task("lisbon", "t-lisbon-tram", "Check the tram pass", "m-lisbon-maya", "2026-11-11", "blocked", "Wait for the new timetable.", 4),

  task("friends", "t-friends-address", "Send the address", "m-friends-maya", "2026-11-20", "doing", "Include the buzzer code.", 1),
  task("friends", "t-friends-table", "Plan the table", "m-friends-elle", "2026-11-22", "open", "Eight seats, one bench.", 2),
  task("friends", "t-friends-turkey", "Order the turkey", "m-friends-jon", "2026-11-21", "open", "Free-range, 5kg.", 3),
  task("friends", "t-friends-playlist", "Make the playlist", "m-friends-sam", "2026-11-24", "done", "No Mariah until pudding.", 4),
  task("friends", "t-friends-ice", "Buy ice", "m-friends-ravi", "2026-11-26", "open", "Two bags, not one.", 5),
  task("friends", "t-friends-cleanup", "Book the cleaner", "m-friends-toni", "2026-11-27", "open", "Morning after, 10:00.", 6),

  task("move", "t-move-van", "Book the van", "m-move-toni", "2026-11-28", "doing", "Transit, 3.5m, morning pickup.", 1),
  task("move", "t-move-boxes", "Pack the archive", "m-move-maya", "2026-12-01", "open", "Label by year.", 2),
  task("move", "t-move-keys", "Hand back the keys", "m-move-jon", "2026-12-06", "open", "Before 17:00.", 3),
  task("move", "t-move-parking", "Sort the parking bay", "m-move-toni", "2026-12-02", "blocked", "Wait for the council permit.", 4),

  task("halloween", "t-halloween-wine", "Chill the wine", "m-halloween-maya", "2026-10-31", "doing", "White in the fridge, red on the shelf.", 1),
  task("halloween", "t-halloween-playlist", "Print the playlist QR", "m-halloween-priya", "2026-10-31", "done", "One per table.", 2),
  task("halloween", "t-halloween-glasses", "Bring the extra glasses", "m-halloween-ravi", "2026-10-31", "open", "The box in the hallway.", 3),
];

function activity(eventId: string, id: string, actorId: string, message: string, kind: Activity["kind"], createdAt: string): Activity {
  return { id, eventId, actorId, message, kind, createdAt };
}

// Tasks: the same plans, with time in them. Seeded so the day surface has something to show in demo mode.
function slot(
  eventId: string,
  id: string,
  title: string,
  ownerMemberId: string,
  startsAt: string,
  endsAt: string,
  status: TaskStatus = "planned",
  responsibilityId: string | null = null,
  notes = "",
): Task {
  return {
    id, eventId, responsibilityId, ownerMemberId, title, notes,
    startsAt, endsAt, kind: "plan", status,
    createdBy: "p-maya", createdAt: T, updatedAt: T,
  };
}

const tasks: Task[] = [
  slot("mums", "k-mums-breakfast", "Breakfast together", "m-mums-maya", "2026-11-07T08:30:00.000Z", "2026-11-07T10:00:00.000Z", "planned", null, "The long table at the back."),
  slot("mums", "k-mums-cake", "Collect the cake", "m-mums-jon", "2026-11-07T11:00:00.000Z", "2026-11-07T12:00:00.000Z", "planned", "t-mums-cake", "Then straight to the garden room."),
  slot("mums", "k-mums-room", "Set the room", "m-mums-ravi", "2026-11-07T15:00:00.000Z", "2026-11-07T17:00:00.000Z", "planned", "t-mums-room", "Chairs, flowers, the photo table."),
  slot("mums", "k-mums-photos", "Photos on the wall", "m-mums-elle", "2026-11-07T16:00:00.000Z", "2026-11-07T17:30:00.000Z", "planned", "t-mums-photos"),
  slot("lisbon", "k-lisbon-dinner", "Dinner at the restaurant", "m-lisbon-elle", "2026-11-13T19:30:00.000Z", "2026-11-13T21:30:00.000Z", "planned", "t-lisbon-restaurant", "Six of us, under the name Jollimo."),
  slot("lisbon", "k-lisbon-airport", "Airport to the flat", "m-lisbon-elle", "2026-11-12T14:00:00.000Z", "2026-11-12T15:30:00.000Z", "planned", null, "Two taxis, or the metro if the bags are light."),
];

const activities: Activity[] = [
  activity("mums", "a-mums-1", "p-maya", "moved “Confirm the room” to In progress", "responsibility", "2026-10-31T07:42:00.000Z"),
  activity("mums", "a-mums-2", "p-jon", "completed “Order the cake”", "responsibility", "2026-10-30T15:18:00.000Z"),
  activity("mums", "a-mums-3", "p-maya", "changed Priya’s primary role to Transport", "people", "2026-10-29T11:06:00.000Z"),
  activity("mums", "a-mums-4", "p-ravi", "added a note to “Send the address”", "responsibility", "2026-10-28T18:20:00.000Z"),

  activity("lisbon", "a-lisbon-1", "p-elle", "moved “Book the restaurant” to In progress", "responsibility", "2026-10-30T16:12:00.000Z"),
  activity("lisbon", "a-lisbon-2", "p-jon", "completed “Share the flight times”", "responsibility", "2026-10-29T09:40:00.000Z"),
  activity("lisbon", "a-lisbon-3", "p-maya", "joined as Co-planner", "people", "2026-10-18T14:30:00.000Z"),

  activity("friends", "a-friends-1", "p-sam", "completed “Make the playlist”", "responsibility", "2026-10-30T20:05:00.000Z"),
  activity("friends", "a-friends-2", "p-toni", "joined as Clean-up", "people", "2026-10-24T12:10:00.000Z"),
  activity("friends", "a-friends-3", "p-maya", "created the event", "event", "2026-10-20T10:00:00.000Z"),

  activity("move", "a-move-1", "p-jon", "created the event", "event", "2026-10-23T08:40:00.000Z"),
  activity("move", "a-move-2", "p-toni", "joined as Van & muscle", "people", "2026-10-24T09:00:00.000Z"),
  activity("move", "a-move-3", "p-maya", "added “Pack the archive”", "responsibility", "2026-10-29T11:00:00.000Z"),

  activity("halloween", "a-halloween-1", "p-priya", "completed “Print the playlist QR”", "responsibility", "2026-10-31T07:10:00.000Z"),
  activity("halloween", "a-halloween-2", "p-maya", "created the event", "event", "2026-10-27T18:00:00.000Z"),
];

export function createSeedState(): AppState {
  return {
    version: 1,
    currentProfileId: "p-maya",
    profiles,
    events,
    roles,
    members,
    responsibilities,
    tasks,
    guests,
    dateOptions: [],
    dateVotes: [],
    inviteLinks: [],
    costs: demoCosts(),
    settlements: [],
    invitations,
    activities,
  };
}
