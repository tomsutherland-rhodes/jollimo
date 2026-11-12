import type { Capability, DateMode } from "./types";

// TEMPLATES.
//
// A blank plan is the hardest screen in the product: it asks somebody to invent roles, invent jobs, and think of the
// things they will only remember too late. Every real event of a given kind needs broadly the same work in broadly the
// same order — a birthday needs a venue booked before invitations go out, and a team offsite needs travel booked after
// the dates are agreed.
//
// So the templates carry the *order* as well as the list: every job is a distance from the day (negative before, zero
// on the day, positive after), which means applying one to a plan in December produces a December schedule, and moving
// the plan moves the whole schedule with it.

export interface TemplateRole {
  name: string;
  description: string;
  capabilities: Capability[];
  color: string;
  ink: string;
}

export interface TemplateJob {
  title: string;
  notes: string;
  /** Days relative to the plan's first day. -14 = two weeks before. */
  offset: number;
  /** Index into the template's roles, so the job starts with the right owner. */
  role: number;
}

export interface PlanTemplate {
  id: string;
  name: string;
  blurb: string;
  /** What kind of plan this is, for the date shape. */
  dateMode: DateMode;
  roles: TemplateRole[];
  jobs: TemplateJob[];
}

const CAP = {
  all: ["view_event", "edit_event", "manage_people", "manage_roles", "manage_responsibilities", "update_own", "comment", "export_event"] as Capability[],
  coordinator: ["view_event", "edit_event", "manage_responsibilities", "update_own", "comment", "export_event"] as Capability[],
  owner: ["view_event", "update_own", "comment"] as Capability[],
};

export const TEMPLATES: PlanTemplate[] = [
  {
    id: "blank",
    name: "Start from nothing",
    blurb: "One plan, one owner, no assumptions.",
    dateMode: "single",
    roles: [],
    jobs: [],
  },
  {
    id: "birthday",
    name: "Birthday or anniversary",
    blurb: "A venue, a table, a cake, and the people who matter.",
    dateMode: "single",
    roles: [
      { name: "Host", description: "Runs the day and holds the plan together.", capabilities: CAP.coordinator, color: "#e4ead8", ink: "#2e3920" },
      { name: "Venue", description: "The room, the table and the timings.", capabilities: CAP.owner, color: "#f6ecd8", ink: "#6b4d16" },
      { name: "Food and drink", description: "The menu, the cake and the dietary notes.", capabilities: CAP.owner, color: "#f7e3da", ink: "#8a3a24" },
      { name: "Guest list", description: "Who is coming, and who has replied.", capabilities: CAP.owner, color: "#e8e6f0", ink: "#3d3a5c" },
    ],
    jobs: [
      { title: "Agree the budget", notes: "One number everybody can work inside.", offset: -56, role: 0 },
      { title: "Book the venue or the table", notes: "Nothing else can be settled until this is.", offset: -42, role: 1 },
      { title: "Send the invitations", notes: "One link, one RSVP.", offset: -28, role: 3 },
      { title: "Order the cake", notes: "Check what they can eat.", offset: -14, role: 2 },
      { title: "Confirm numbers with the venue", notes: "Headcount and any dietary needs.", offset: -7, role: 1 },
      { title: "Buy the drinks", notes: "Enough, and something without alcohol.", offset: -2, role: 2 },
      { title: "Make the playlist", notes: "Two hours, no surprises.", offset: -1, role: 0 },
      { title: "Send the thank-yous", notes: "The part everybody forgets.", offset: 2, role: 0 },
    ],
  },
  {
    id: "party",
    name: "Party or celebration",
    blurb: "A room full of people, music that works, and enough food.",
    dateMode: "single",
    roles: [
      { name: "Host", description: "Runs the evening.", capabilities: CAP.coordinator, color: "#e4ead8", ink: "#2e3920" },
      { name: "Venue", description: "The space, the setup and the sound.", capabilities: CAP.owner, color: "#f6ecd8", ink: "#6b4d16" },
      { name: "Food and drink", description: "Menu, quantities, dietary needs.", capabilities: CAP.owner, color: "#f7e3da", ink: "#8a3a24" },
      { name: "Guest list", description: "Invitations and replies.", capabilities: CAP.owner, color: "#e8e6f0", ink: "#3d3a5c" },
      { name: "Music", description: "Sound, playlist and the neighbours.", capabilities: CAP.owner, color: "#e3eef2", ink: "#25505e" },
    ],
    jobs: [
      { title: "Set the date and the venue", notes: "Everything else hangs off these.", offset: -56, role: 0 },
      { title: "Send the invitations", notes: "With the address and the end time.", offset: -35, role: 3 },
      { title: "Plan the food", notes: "Quantities matter more than the menu.", offset: -21, role: 2 },
      { title: "Sort the music and the sound", notes: "Who is bringing what, and until when.", offset: -14, role: 4 },
      { title: "Confirm numbers", notes: "Food, drink and space all need this.", offset: -7, role: 3 },
      { title: "Buy and chill the drinks", notes: "Including the soft ones.", offset: -2, role: 2 },
      { title: "Set up the room", notes: "Tables, lights, bins, and the way in.", offset: 0, role: 1 },
      { title: "Clear up and settle up", notes: "Deposits, lost glasses, thank-yous.", offset: 1, role: 0 },
    ],
  },
  {
    id: "offsite",
    name: "Team offsite",
    blurb: "Dates, travel, an agenda somebody will actually follow.",
    dateMode: "range",
    roles: [
      { name: "Lead", description: "Owns the outcome of the two days.", capabilities: CAP.coordinator, color: "#e4ead8", ink: "#2e3920" },
      { name: "Venue", description: "The room, the kit and the food.", capabilities: CAP.owner, color: "#f6ecd8", ink: "#6b4d16" },
      { name: "Travel", description: "Getting everybody there and back.", capabilities: CAP.owner, color: "#e3eef2", ink: "#25505e" },
      { name: "Agenda", description: "What happens in the room, hour by hour.", capabilities: CAP.owner, color: "#e8e6f0", ink: "#3d3a5c" },
    ],
    jobs: [
      { title: "Agree the dates", notes: "Check the diary before booking anything.", offset: -42, role: 0 },
      { title: "Book the venue", notes: "Room, screen, and lunch sorted together.", offset: -35, role: 1 },
      { title: "Book the travel", notes: "Trains where possible; receipts saved.", offset: -28, role: 2 },
      { title: "Draft the agenda", notes: "Three outcomes, not fourteen slides.", offset: -14, role: 3 },
      { title: "Collect dietary requirements", notes: "Ask once, note it down.", offset: -10, role: 1 },
      { title: "Send joining details", notes: "Where, when, and what to bring.", offset: -3, role: 0 },
      { title: "Run the two days", notes: "Somebody keeps the time.", offset: 0, role: 0 },
      { title: "Collect the feedback", notes: "Three questions, sent the next morning.", offset: 1, role: 0 },
    ],
  },
  {
    id: "trip",
    name: "Trip or weekend away",
    blurb: "Beds, transport, something to do, and the costs split fairly.",
    dateMode: "range",
    roles: [
      { name: "Lead", description: "Keeps the plan moving.", capabilities: CAP.coordinator, color: "#e4ead8", ink: "#2e3920" },
      { name: "Beds", description: "Where everybody sleeps.", capabilities: CAP.owner, color: "#f6ecd8", ink: "#6b4d16" },
      { name: "Travel", description: "Getting there together.", capabilities: CAP.owner, color: "#e3eef2", ink: "#25505e" },
      { name: "Food and things", description: "Meals, bookings, and the one activity.", capabilities: CAP.owner, color: "#f7e3da", ink: "#8a3a24" },
    ],
    jobs: [
      { title: "Agree the dates", notes: "Use the poll before booking.", offset: -56, role: 0 },
      { title: "Book the beds", notes: "One house beats four hotel rooms.", offset: -49, role: 1 },
      { title: "Book the travel", notes: "Tickets together, one booking reference.", offset: -42, role: 2 },
      { title: "Book one thing to do", notes: "One, not a timetable.", offset: -21, role: 3 },
      { title: "Plan the meals", notes: "Who cooks, who shops, who cannot eat what.", offset: -14, role: 3 },
      { title: "Send the packing list", notes: "And the address, and the arrival time.", offset: -7, role: 0 },
      { title: "Check everybody in", notes: "Tickets, passports, keys.", offset: -1, role: 2 },
      { title: "Split the costs", notes: "Who paid what, and who owes whom.", offset: 2, role: 0 },
    ],
  },
  {
    id: "coffee",
    name: "Coffee morning or small fundraiser",
    blurb: "A room, a cake stall, and a number to raise.",
    dateMode: "single",
    roles: [
      { name: "Organiser", description: "Runs the morning.", capabilities: CAP.coordinator, color: "#e4ead8", ink: "#2e3920" },
      { name: "Venue", description: "The hall, the key and the tables.", capabilities: CAP.owner, color: "#f6ecd8", ink: "#6b4d16" },
      { name: "Cakes", description: "Who is baking, and what.", capabilities: CAP.owner, color: "#f7e3da", ink: "#8a3a24" },
      { name: "Money", description: "The float, the tin and the total.", capabilities: CAP.owner, color: "#e8e6f0", ink: "#3d3a5c" },
    ],
    jobs: [
      { title: "Book the room", notes: "And check the key situation.", offset: -28, role: 1 },
      { title: "Ask people to bake", notes: "A sign-up list beats a group chat.", offset: -21, role: 2 },
      { title: "Sort the float", notes: "Small notes and coins.", offset: -7, role: 3 },
      { title: "Put up the posters", notes: "Two weeks out, and again on the day.", offset: -10, role: 0 },
      { title: "Set up the tables", notes: "Cake end, money end, tea in the middle.", offset: 0, role: 1 },
      { title: "Count the takings", notes: "Two people, written down.", offset: 0, role: 3 },
      { title: "Thank the bakers", notes: "ByName, in public.", offset: 1, role: 0 },
    ],
  },
];

export function getTemplate(id: string): PlanTemplate | undefined {
  return TEMPLATES.find((template) => template.id === id);
}

/** The date a template job lands on, for a plan starting on a given day. */
export function templateJobDate(startDate: string, offset: number): string {
  const time = Date.parse(`${startDate}T00:00:00Z`);
  if (Number.isNaN(time)) return startDate;
  return new Date(time + offset * 86_400_000).toISOString().slice(0, 10);
}
