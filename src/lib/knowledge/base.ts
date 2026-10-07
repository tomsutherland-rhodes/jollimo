import type { BudgetTemplate, QuantityRule, RunningOrderTemplate, StepTemplate, WrongTemplate } from "./types";

// What is true of every event, whatever it is. Each event type adds to this.

export const BASE_STEPS: StepTemplate[] = [
  // Start
  {
    seat: "chair",
    stage: "start",
    title: "Name the event, pick the date, guess the headcount",
    key: "event-named",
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
  {
    seat: "safety",
    stage: "plan",
    title: "Write the risk assessment",
    note: "One page: what could go wrong, what we would do about it, and whose job that is. Do it before you book anything you cannot undo, and read it out at the first meeting.",
    dueDay: 50,
  },
  {
    seat: "ops",
    stage: "plan",
    title: "Sort out parking and how people arrive",
    note: "Where they park, where they are dropped off, and what happens when the first forty cars arrive at once. Ask the venue rather than deciding from the map.",
    dueDay: 30,
  },
  {
    seat: "ops",
    stage: "plan",
    title: "Check that everyone can get in and take part",
    note: "A step-free way in, an accessible toilet, a seat for anyone who needs one, and somewhere quiet to sit down. Ask two people who are actually coming rather than deciding for them.",
    dueDay: 30,
  },
  {
    seat: "ops",
    stage: "plan",
    title: "Work out the bins and who empties them",
    note: "What goes in what, where they stand, and who takes them away at the end. Rubbish left on a field is the difference between being asked back and not.",
    dueDay: 21,
  },

  // Money
  {
    seat: "treasurer",
    stage: "money",
    title: "Go through the starting budget",
    key: "budget-reviewed",
    note: "I have filled in a budget for an event this size. The numbers are a starting point, not a verdict. Change any line. Add what I missed. Then the chair signs it off.",
    dueDay: 55,
    link: "money",
  },
  {
    seat: "chair",
    stage: "money",
    title: "Approve the budget",
    key: "budget-approved",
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
    title: "Build the {person} list",
    key: "guest-list-built",
    note: "Names and emails. Do it properly once. Everything after this, invitations, reminders, the door list, thank-yous, comes off this list.",
    dueDay: 35,
    link: "guests",
  },
  {
    seat: "volunteers",
    stage: "people",
    title: "Build the rota",
    note: "Who is on when, for how long, and who relieves them. Nobody on for more than four hours, and a name against every gap before the day rather than on it.",
    dueDay: 14,
  },
  {
    seat: "catering",
    stage: "people",
    title: "Feed the helpers",
    note: "A meal and cold water for the crew, at a time they can actually stop to eat it. The people who were too busy to eat are the ones who do not come back.",
    dueDay: 7,
  },

  // Invite
  {
    seat: "chair",
    stage: "invite",
    title: "Say when it goes live",
    key: "gone-live",
    note: "Going live publishes the public page so people can see it and reply, and it is the moment the fee is charged. For a party, sending the invitations does this for you. For a fair or a fundraiser with no list, press Go live and share the page.",
    dueDay: 22,
    link: "guests",
  },
  {
    seat: "comms",
    stage: "invite",
    title: "Send the invitations",
    key: "invitations-sent",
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
    key: "reminder-sent",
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
  {
    seat: "comms",
    stage: "invite",
    title: "Decide about photographs",
    note: "Who is taking them, where they go afterwards, and who has said no. Children especially: ask the parents, and have a way to see who said no on the day.",
    dueDay: 14,
  },
  {
    seat: "ops",
    stage: "invite",
    title: "Make the signs",
    note: "From the road, at the door, and the one that stops people walking into the kitchen. Hand-written and up beats printed and late.",
    dueDay: 10,
  },
  {
    seat: "ops",
    stage: "invite",
    title: "Write the pack-down plan",
    note: "What comes down in what order, who is doing it, and by when. The venue's deadline for getting out is usually the one that costs money.",
    dueDay: 7,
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
  {
    seat: "safety",
    stage: "day",
    title: "Keep an incident log",
    note: "One page, on paper, at the door: what happened, when, and who dealt with it. Almost nothing goes in it. When something does, you will be glad it exists.",
    dueDay: 0,
  },
  {
    seat: "ops",
    stage: "day",
    title: "Say where lost property goes",
    note: "One box, one person, one phone number, and that number on the poster. Decide it before the day rather than at eleven at night.",
    dueDay: 0,
  },
  {
    seat: "ops",
    stage: "day",
    title: "Do the last look round",
    note: "Lights, doors, the cash, the keys, the gas, and a walk through every room before the last person leaves. The same person checks the same list every time.",
    dueDay: 0,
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
    key: "thank-yous-sent",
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
    key: "closed",
    note: "Once the money is in, the report is done and the thank-yous are out, close it. It stays here for next time.",
    dueDay: -10,
  },
  {
    seat: "comms",
    stage: "after",
    title: "Ask three questions",
    note: "To the {people}: what worked, what did not, would you come again. To the helpers, the same three. Sent the day after, while they still remember.",
    dueDay: -3,
    link: "guests",
  },
  {
    seat: "chair",
    stage: "after",
    title: "Write down what went wrong",
    note: "Half a page while it is fresh, put where the committee will find it next time. The same few things go wrong at every event, and one page is what stops the fourth.",
    dueDay: -7,
  },
  {
    seat: "ops",
    stage: "after",
    title: "Hand over the kit and the logins",
    note: "The float, the card reader, the box of cables, the keys, the accounts, and who owes what to whom. One list, one handover, so nothing lives in one person's car.",
    dueDay: -10,
  },
  {
    seat: "chair",
    stage: "after",
    title: "Put the next one in the diary",
    note: "Pick the date while everyone is still pleased with themselves, and write down the two things you would do differently. That is how a committee gets better at this.",
    dueDay: -14,
  },
];

// Groups of steps that only some events need. A type borrows them in one line rather than repeating
// the wording, and the list of who borrows what is in index.ts where it can be read in one go.
//
// Nothing here is stamped into every event: a braai does not get a ticket shop, and a birthday does
// not get a noise curfew.
//
// TICKETED_STEPS is borrowed by no type at all, on purpose. Selling tickets is a decision a
// committee makes rather than a property of the kind of event, so those five jobs are offered in the
// catalogue on the roles sheet instead. They arrive only if somebody asks for them.

export const OUTDOOR_STEPS: StepTemplate[] = [
  {
    seat: "ops",
    stage: "plan",
    title: "Count the toilets we need, and book them",
    note: "One per fifty people for a day, more if there is drink. Ask about servicing, about hand-washing, and about the accessible one, which is the one people forget.",
    dueDay: 45,
  },
  {
    seat: "ops",
    stage: "plan",
    title: "Book the waste collection or the skip",
    note: "Agree what is taken away and when, and who is allowed to put things in it. A skip that arrives on the day is a skip nobody has time to fill properly.",
    dueDay: 21,
  },
  {
    seat: "ops",
    stage: "day",
    title: "Do the litter pick",
    note: "Two people with bags and gloves, an hour at the end, and one walk round the field the next morning. It is the cheapest goodwill there is.",
    dueDay: -1,
  },
  {
    seat: "ops",
    stage: "invite",
    title: "Sort out drinking water and hand-washing",
    note: "A tap people can find, cups if they need them, and somewhere to wash hands near the food. On a hot day this is the job that keeps everybody upright.",
    dueDay: 14,
  },
];

export const LICENSED_STEPS: StepTemplate[] = [
  {
    seat: "ops",
    stage: "plan",
    title: "Sort the licences and permissions we need",
    note: "Alcohol, music, food, trading, a raffle, a road. Most are cheap and slow rather than expensive. Find out which apply to you before you promise anything on a poster.",
    dueDay: 45,
  },
  {
    seat: "comms",
    stage: "invite",
    title: "Tell the neighbours, and know the noise curfew",
    note: "A note through the nearest doors with a phone number on it, and the time the music has to stop. The neighbours are the difference between a complaint and a shrug.",
    dueDay: 14,
  },
];

export const POWER_STEPS: StepTemplate[] = [
  {
    seat: "ops",
    stage: "plan",
    title: "Work out the power",
    note: "What needs plugging in, what the supply can take, whether a generator is needed, and where the cables run so that nobody trips over them in the dark.",
    dueDay: 30,
  },
  {
    seat: "programme",
    stage: "plan",
    title: "Book the sound and the lights",
    note: "Who brings it, who works it, and when they can get in to set it up. Ask what happens if it fails, because that is the question you will be asked on the day.",
    dueDay: 30,
  },
  {
    seat: "programme",
    stage: "day",
    title: "Check the microphone and the clicker",
    note: "With the person who is actually using them, in the room they are using them in. A speaker who cannot be heard loses the room in ninety seconds.",
    dueDay: -1,
  },
];

export const FIRST_AID_STEPS: StepTemplate[] = [
  {
    seat: "safety",
    stage: "plan",
    title: "Book first aid cover",
    note: "How many people, where they stand, and how an ambulance would get in. For anything with children or running, this is not optional and it is not expensive.",
    dueDay: 30,
  },
];

export const CHILD_STEPS: StepTemplate[] = [
  {
    seat: "safety",
    stage: "plan",
    title: "Write down how we look after the children",
    note: "Who is responsible for them, the ratio of adults to children, and the rule about being alone with somebody else's child. A meeting point and a name if one goes missing.",
    dueDay: 45,
  },
];

export const TICKETED_STEPS: StepTemplate[] = [
  {
    seat: "treasurer",
    stage: "money",
    title: "Set up the ticket types and put them on sale",
    note: "One price, maybe a cheaper one for students, a limit per person, and the number you are willing to sell. Then put it on the poster and in the invitation.",
    dueDay: 40,
    link: "ticketing",
  },
  {
    seat: "treasurer",
    stage: "money",
    title: "Buy a ticket yourself, then refund it",
    note: "The only way to know the whole thing works before a stranger tries it. Card, confirmation, ticket, refund. Twenty minutes now saves a week of embarrassment.",
    dueDay: 39,
    link: "ticketing",
  },
  {
    seat: "treasurer",
    stage: "money",
    title: "Decide the refund policy and publish it",
    note: "What happens if somebody cannot come, and what happens if we cancel. One line on the ticket page, in plain words, before the first ticket is sold.",
    dueDay: 40,
    link: "ticketing",
  },
  {
    seat: "secretary",
    stage: "money",
    title: "Write the door list, with the comps on it",
    note: "Everyone who has paid, everyone who is coming in free, and who authorised it. One list, printed, with a pen, because the signal will be worse than you think.",
    dueDay: 10,
    link: "guests",
  },
  {
    seat: "treasurer",
    stage: "after",
    title: "Add up the takings against the shop",
    note: "The door, the card reader and the tickets sold, against the money that arrived. Do it the next morning, while you can still remember who paid cash.",
    dueDay: -2,
    link: "report",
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
