import type { BudgetTemplate, QuantityRule, RunningOrderTemplate, StepTemplate, WrongTemplate } from "./types";

// What is true of every event, whatever it is. Each event type adds to this.

export const BASE_STEPS: StepTemplate[] = [
  // Start
  {
    seat: "chair",
    stage: "start",
    title: "Name the event, pick the date, guess the headcount",
    note: "Done. You did this when you started. Change any of it from the event settings if it moves.",
    dueDay: 90,
  },
  {
    seat: "chair",
    stage: "start",
    title: "Decide who else is on the committee",
    note: "You are holding every seat right now. You do not have to fill them all today, but decide which ones you will hand over. Even a family party goes better with a treasurer who is not you.",
    dueDay: 80,
    link: "seats",
  },
  // Plan
  {
    seat: "ops",
    stage: "plan",
    title: "Confirm the venue and what comes with it",
    note: "Write down what the venue provides and what it does not. Tables, chairs, power, loos, a fridge, parking, a wet weather option. What it does not provide goes on the hire list.",
    dueDay: 70,
    link: "suppliers",
  },
  {
    seat: "safety",
    stage: "plan",
    title: "Write the wet weather plan",
    note: "Every outdoor event needs one, and every indoor event needs one for the car park. Where do people go, what gets moved under cover, who decides and by what time.",
    dueDay: 60,
    link: "day",
  },
  {
    seat: "safety",
    stage: "plan",
    title: "Go through the what-goes-wrong list",
    note: "I have started the list for this kind of event. Read it, add what you know, and make sure every line has a spare and a person. This is the part most people skip and regret.",
    dueDay: 55,
    link: "day",
  },
  {
    seat: "secretary",
    stage: "plan",
    title: "Hold the first committee meeting",
    note: "Even if the committee is you and your wife at the kitchen table. The agenda is ready. Write down who said they would do what, and it becomes a task.",
    dueDay: 60,
    link: "meetings",
  },
  {
    seat: "programme",
    stage: "plan",
    title: "Draft the running order",
    note: "Start time, food time, speeches, the main thing, the end. I have put a first draft in. Move things around until it feels right, then leave it alone.",
    dueDay: 45,
    link: "running-order",
  },
  // Money
  {
    seat: "treasurer",
    stage: "money",
    title: "Go through the starting budget",
    note: "I have filled in a budget for an event this size. The numbers are a starting point, not a verdict. Change any line. Add what I missed. Then the chair signs it off.",
    dueDay: 55,
    link: "money",
  },
  {
    seat: "chair",
    stage: "money",
    title: "Approve the budget",
    note: "Look at the total, decide if you can live with it, and say so. After this, every change to the budget is a decision, not a drift.",
    dueDay: 50,
    link: "money",
  },
  {
    seat: "ops",
    stage: "money",
    title: "Send briefs to suppliers and get quotes back",
    note: "Two quotes for anything that costs real money. I will write the email. You add their addresses. Their replies come back into this event, not into your inbox.",
    dueDay: 45,
    link: "suppliers",
  },
  {
    seat: "treasurer",
    stage: "money",
    title: "Record every payment as it happens",
    note: "The day you pay a deposit, put it in. Not at the end from a shoebox of receipts. The report writes itself if you do this.",
    dueDay: 30,
    link: "money",
  },
  // People
  {
    seat: "chair",
    stage: "people",
    title: "Fill every seat",
    note: "Any seat you still hold at thirty days out, you will be doing on the day. Hand it over now while people still have time to say yes.",
    dueDay: 30,
    link: "seats",
  },
  {
    seat: "comms",
    stage: "people",
    title: "Build the guest list",
    note: "Names and emails. Do it properly once. Everything after this, invitations, reminders, the door list, thank-yous, comes off this list.",
    dueDay: 35,
    link: "guests",
  },
  // Invite
  {
    seat: "chair",
    stage: "invite",
    title: "Say when it goes live",
    note: "Going live publishes the public page so people can see it and reply, and it is the moment the fee is charged. For a party, sending the invitations does this for you. For a fair or a fundraiser with no list, press Go live and share the page.",
    dueDay: 22,
    link: "guests",
  },
  {
    seat: "comms",
    stage: "invite",
    title: "Send the invitations",
    note: "The event page is ready to share. Send the invitations from here so replies come back here. Three weeks out is right for most things. Longer for a wedding or a reunion.",
    dueDay: 21,
    link: "guests",
  },
  {
    seat: "catering",
    stage: "invite",
    title: "Set the shopping list from the real headcount",
    note: "Once replies are in, I redo the quantities from the number actually coming. Ice first. There is never enough ice.",
    dueDay: 10,
    link: "shopping",
  },
  {
    seat: "comms",
    stage: "invite",
    title: "Send a reminder to anyone who has not replied",
    note: "People mean to reply and forget. One polite nudge a week before gets most of them. I will send it.",
    dueDay: 7,
    link: "guests",
  },
  {
    seat: "catering",
    stage: "invite",
    title: "Do the shopping",
    note: "Everything that keeps, two or three days out. Ice and fresh things the day before or the morning of.",
    dueDay: 3,
    link: "shopping",
  },
  {
    seat: "programme",
    stage: "invite",
    title: "Confirm the running order with everyone on it",
    note: "Anyone giving a speech, cutting a cake or being the MC needs to know the time. Tell them now, and tell them again the day before.",
    dueDay: 5,
    link: "running-order",
  },
  // The day
  {
    seat: "ops",
    stage: "day",
    title: "Set up",
    note: "Start earlier than you think. Everything takes longer with people asking where the plates are.",
    dueDay: 0,
    link: "day",
  },
  {
    seat: "safety",
    stage: "day",
    title: "Walk the site before anyone arrives",
    note: "First aid kit where you can find it. Fire extinguisher near the fire. Extension cords taped down. Gate closed if there are small children.",
    dueDay: 0,
    link: "day",
  },
  {
    seat: "treasurer",
    stage: "day",
    title: "Set up the float and the cash tin",
    note: "Small change, a tin, one person responsible. Count it at the start and again at the end and write both numbers down.",
    dueDay: 0,
    link: "money",
  },
  {
    seat: "secretary",
    stage: "day",
    title: "Stand at the door with the list",
    note: "Tick people in. A headcount at the end is the number the treasurer needs.",
    dueDay: 0,
    link: "day",
  },
  // After
  {
    seat: "ops",
    stage: "after",
    title: "Return hired things and get deposits back",
    note: "Within a week. Deposits are money you already have. Do not leave them with the hire company.",
    dueDay: -5,
    link: "money",
  },
  {
    seat: "comms",
    stage: "after",
    title: "Send the thank-yous",
    note: "Everyone who helped, everyone who came, anyone who gave something. A short note within the week. I will send it.",
    dueDay: -5,
    link: "guests",
  },
  {
    seat: "treasurer",
    stage: "after",
    title: "Finish the financial report",
    note: "Enter the last receipts, tick off who has paid, and the report is done. I will read it to you so you can read it to anyone else.",
    dueDay: -7,
    link: "report",
  },
  {
    seat: "chair",
    stage: "after",
    title: "Close the event",
    note: "Once the money is in, the report is done and the thank-yous are out, close it. It stays here for next time.",
    dueDay: -10,
  },
];

export const BASE_BUDGET: BudgetTemplate[] = [
  { seat: "treasurer", title: "Jollimo event fee", direction: "out", fixed: 0 }, // set at stamp time
  { seat: "safety", title: "First aid kit and spares", direction: "out", fixed: 40, isSpare: true },
  { seat: "ops", title: "Rubbish bags, cleaning, sundries", direction: "out", perHead: 1 },
];

export const BASE_QUANTITIES: QuantityRule[] = [
  { seat: "catering", item: "Ice", unit: "kg", perHead: 1, hotFactor: 1.6, margin: 0.3, minimum: 10 },
  { seat: "catering", item: "Water", unit: "litres", perHead: 1, hotFactor: 1.5, margin: 0.2 },
  { seat: "catering", item: "Soft drinks", unit: "cans", perHead: 2, hotFactor: 1.3, margin: 0.15 },
  { seat: "catering", item: "Cups or glasses", unit: "each", perHead: 2, margin: 0.25 },
  { seat: "catering", item: "Plates", unit: "each", perHead: 1.5, margin: 0.2 },
  { seat: "catering", item: "Serviettes", unit: "each", perHead: 4, margin: 0.2 },
  { seat: "ops", item: "Loo paper", unit: "rolls", perHead: 0.15, margin: 0.5, minimum: 4 },
  { seat: "ops", item: "Rubbish bags", unit: "each", perHead: 0.1, margin: 0.5, minimum: 6 },
  { seat: "ops", item: "Chairs", unit: "each", perHead: 0.8, margin: 0.1 },
];

export const BASE_WRONG: WrongTemplate[] = [
  {
    seat: "catering",
    problem: "The ice runs out by the second hour",
    spare: "Buy a third more ice than the sums say and keep it in a cooler box in the shade, not the fridge",
    planB: "Know the nearest garage that sells ice and who is sober enough to drive there",
  },
  {
    seat: "catering",
    problem: "Glasses break",
    spare: "A box of spare cups or glasses, a dustpan and brush, and a bin near the drinks",
    planB: "Switch to the spare cups and keep the broken area clear until it is swept",
  },
  {
    seat: "safety",
    problem: "It rains",
    spare: "Gazebos up before it starts, not when it starts. Towels. A dry place for coats and bags",
    planB: "Move the food and the speeches under cover in that order, and the chair says so, loudly, once",
  },
  {
    seat: "safety",
    problem: "Someone gets hurt",
    spare: "A first aid kit you have opened and checked, and the address of the venue written down for an ambulance",
    planB: "One named person deals with it. Everyone else carries on",
  },
  {
    seat: "ops",
    problem: "The power trips or the extension cord is too short",
    spare: "A spare extension cord, a multiplug, and gaffer tape",
    planB: "Move the thing that needs power, not the party",
  },
  {
    seat: "ops",
    problem: "Not enough chairs or tables",
    spare: "Hire ten percent more than the headcount says",
    planB: "Older people sit first. Everyone else stands, and nobody minds",
  },
  {
    seat: "comms",
    problem: "People arrive early, or late, or with extra children",
    spare: "Something to drink for early arrivals, a plate kept back for late ones, and a few more of everything for the extras",
    planB: "Smile. The headcount was always a guess",
  },
  {
    seat: "programme",
    problem: "The speeches run long",
    spare: "Tell each speaker their time, and mean it",
    planB: "The MC has a signal and uses it",
  },
  {
    seat: "programme",
    problem: "The music stops",
    spare: "A second phone with the playlist downloaded, and a charger",
    planB: "Someone with a loud voice and a good story",
  },
];

export const BASE_RUNNING_ORDER: RunningOrderTemplate[] = [
  { phase: "setup", offsetMinutes: -180, what: "Setup crew arrives. Tables, chairs, power, signs", who: "ops" },
  { phase: "setup", offsetMinutes: -120, what: "Catering sets up. Ice into cooler boxes", who: "catering" },
  { phase: "setup", offsetMinutes: -60, what: "Safety walks the site. First aid kit out", who: "safety" },
  { phase: "setup", offsetMinutes: -30, what: "Door set up. List, float, name tags if any", who: "secretary" },
  { phase: "main", offsetMinutes: 0, what: "Doors open. Drinks on arrival", who: "comms" },
  { phase: "main", offsetMinutes: 30, what: "Chair welcomes everyone", who: "chair" },
  { phase: "packdown", offsetMinutes: 360, what: "Pack down. Rubbish out, hired things stacked", who: "ops" },
  { phase: "packdown", offsetMinutes: 390, what: "Count the cash tin. Write both numbers down", who: "treasurer" },
];
