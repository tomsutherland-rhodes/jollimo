// Five example events, end to end, in five currencies, at five points on the path.
// Run with npm run seed. Safe to run twice. It skips any example that already exists.
//
// On your own machine they belong to Joe. With Supabase, set SEED_EMAIL to the email you sign in with
// and they belong to you.

import type { Event, Guest, Message, Step, Supplier } from "@/lib/types";
import { getStore, mode, newId, newToken, now } from "@/lib/store";
import { stampEvent, type StartInput } from "@/lib/stamp";
import { addDays, todayISO, daysToGo } from "@/lib/dates";
import { defaultBrief, sponsorBrief } from "@/lib/briefs";
import { longDate } from "@/lib/dates";
import { appUrl } from "@/lib/mail";
import { seatDescription } from "@/lib/knowledge";

const LOCAL_ACCOUNT_ID = "00000000-0000-4000-8000-000000000001";
const email = (process.env.SEED_EMAIL ?? "joe@jollimo.local").toLowerCase();

async function account() {
  const store = await getStore();
  const byEmail = await store.findOne("accounts", { email });
  if (byEmail) return byEmail;
  return store.insert("accounts", {
    id: email === "joe@jollimo.local" ? LOCAL_ACCOUNT_ID : newId(),
    email,
    name: email === "joe@jollimo.local" ? "Joe" : email.split("@")[0],
    isAdmin: email === "joe@jollimo.local",
    stripeCustomerId: null,
    stripePaymentMethodId: null,
    stripeAccountId: null,
    stripeChargesEnabled: false,
    stripePayoutsEnabled: false,
    createdAt: now(),
  });
}

const t = () => now();
const ago = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

interface Person {
  name: string;
  email: string;
  seat?: string;
}

interface SupplierSeed {
  name: string;
  email: string;
  forWhat: string;
  seat: Supplier["seatKey"];
  kind?: Supplier["kind"];
  quote?: number;
  reply?: string;
  chosen?: boolean;
  sent?: boolean;
}

interface GuestSeed {
  name: string;
  email: string;
  party?: number;
  coming?: boolean | null;
  note?: string;
  paid?: boolean;
  arrived?: boolean;
}

interface Example {
  start: Omit<StartInput, "accountId">;
  seats: Person[];
  suppliers: SupplierSeed[];
  guests: GuestSeed[];
  invited: boolean;
  spend: Record<string, { promised?: number; spent?: number; received?: number; budget?: number }>;
  meetings: { daysAgo: number; title: string; minutes: string; promises: { who: string; what: string; seat: string }[] }[];
  doneRatio: number; // steps due at or before this share of the days to go are done. 0.5 means the first half of the path is ticked. Above 1 means everything.
  planBReady: number; // how many plan B lines are ready
  bought: number; // how many shopping lines are bought
  extraSteps?: { seat: string; stage: Step["stage"]; title: string; note: string; dueDay: number }[];
  closed?: boolean;
}

const today = todayISO();

const BRAAI_NAMES = ["Johan Steyn", "Nandi Zulu", "Pieter de Wet", "Lerato Molefe", "Chris Naude", "Zanele Mthembu", "Willem Kruger", "Ayanda Sithole", "Frik Coetzee", "Palesa Mahlangu", "Dirk Venter", "Busi Nkosi", "Gerhard Fourie", "Nomsa Dube", "Andre Roux", "Lindiwe Cele", "Kobus Malan", "Thabo Mokoena"];
const FAIR_NAMES = ["The Nguyen family", "The Smiths", "The Papadopoulos family", "The O'Briens", "The Chens", "The Mahmoods", "The Kellys", "The Rossis", "The Singhs", "The Wilsons", "The Kims", "The Fernandes family"];
const REUNION_NAMES = ["Amy Barker", "Chris Dowling", "Sophie Ellis", "Mark Fenton", "Laura Grant", "James Holt", "Katie Ingram", "Dan Jarvis", "Hannah Knight", "Ollie Marsh", "Becky Nash", "Sam Oakes", "Gemma Price", "Rob Quinn", "Lucy Reid", "Tom Shaw"];
const SHOW_NAMES = ["Li Wei", "Anna Petrova", "Marcus Hall", "Zhou Yu", "Fiona Clarke", "Deng Hao", "Sofia Marin", "Ben Ashworth", "Xu Ting", "Oliver Grant", "Chen Lu", "Mia Johansson", "Wang Fang", "Daniel Price", "Yang Mei", "Ella Novak"];
const PD_NAMES = ["Grace Tan", "Liu Yang", "Sarah Ng", "David Lim", "Chen Xi", "Priya Nair", "Zhang Wei", "Hannah Ong", "Ken Wong", "Mei Ling", "Jacob Koh", "Lin Fang"];


const EXAMPLES: Example[] = [
  // 1. Just started. A birthday in Cape Town, ZAR. Day 3 of a 60 day run.
  {
    start: { name: "Gran's 80th", type: "birthday", date: addDays(today, 57), place: "At home, Kenilworth", headcount: 40, purpose: "Gran turns eighty and the whole family is coming home for it.", target: null, currency: "ZAR", hotWeather: true },
    seats: [{ name: "Sarah Dlamini", email: "sarah.dlamini@example.com", seat: "treasurer" }],
    suppliers: [{ name: "Bella's Kitchen", email: "bella@example.com", forWhat: "Buffet for 40, mostly cold, one hot dish", seat: "catering", sent: true }],
    guests: [
      { name: "Peter Botha", email: "peter.botha@example.com", party: 2 },
      { name: "Nomvula Khumalo", email: "nomvula@example.com" },
      { name: "John Abrahams", email: "john.abrahams@example.com", party: 4 },
      { name: "Thandi Mokoena", email: "thandi@example.com", party: 3 },
      { name: "Riaan van der Merwe", email: "riaan@example.com", party: 2 },
    ],
    invited: false,
    spend: { Cake: { promised: 1200 } },
    meetings: [],
    doneRatio: 0.85,
    planBReady: 0,
    bought: 0,
  },

  // 2. Mid planning, budget approved, quotes in. A braai in Beijing for the South African community, CNY. 24 days out.
  {
    start: { name: "The Plankie Braai", type: "braai", date: addDays(today, 24), place: "Riverside lawn, Shunyi", headcount: 90, purpose: "A bring-and-braai competition for the South African community in Beijing. One plank, one fire, one afternoon.", target: null, currency: "CNY", hotWeather: false },
    seats: [
      { name: "Mo Naidoo", email: "mo@example.com", seat: "catering" },
      { name: "Lize Pretorius", email: "lize@example.com", seat: "treasurer" },
      { name: "Sipho Ndlovu", email: "sipho@example.com", seat: "safety" },
      { name: "Anke Botha", email: "anke@example.com", seat: "comms" },
    ],
    suppliers: [
      { name: "Shunyi Party Hire", email: "hire@example.com", forWhat: "Six trestle tables, ninety chairs, four gazebos", seat: "ops", sent: true, quote: 3800, reply: "Available on the date. Delivery and collection included. Deposit 30 percent.", chosen: true },
      { name: "Beijing Braai Supplies", email: "wood@example.com", forWhat: "Twelve bags of hardwood, firelighters, four braai grids", seat: "catering", sent: true, quote: 1450, reply: "Yes, in stock. Can deliver the morning of.", chosen: true },
      { name: "The Ice Man", email: "ice@example.com", forWhat: "Sixty kilos of ice, delivered at noon", seat: "catering", sent: true, quote: 420, reply: "Noon is fine. Bring your own cooler boxes or we rent them at 30 each." },
      { name: "Kruger Meats", email: "meat@example.com", forWhat: "Boerewors and lamb chops for ninety, if we go catered", seat: "catering", sent: true },
    ],
    guests: Array.from({ length: 34 }, (_, i) => ({
      name: BRAAI_NAMES[i % BRAAI_NAMES.length] + (i >= BRAAI_NAMES.length ? ` ${i}` : ""),
      email: `braai${i}@example.com`,
      party: [1, 2, 2, 3, 4, 2][i % 6],
      coming: i % 7 === 6 ? null : i % 9 === 8 ? false : true,
      note: i % 11 === 3 ? "Two vegetarians" : "",
      paid: i % 3 !== 0,
    })),
    invited: true,
    spend: {
      "Hire of tables, chairs, gazebos": { promised: 3800, spent: 1140 },
      "Wood, gas, firelighters": { promised: 1450, spent: 0 },
      Meat: { budget: 0 },
      "Entry or ticket money": { budget: 9000, promised: 7200, received: 4800 },
      "Music and prizes": { spent: 600 },
    },
    meetings: [
      {
        daysAgo: 20,
        title: "Kick-off",
        minutes: "Bring and braai, not catered. Entry 100 a head, children free. Mo runs the fires. Lize holds the money. Sipho does fire safety and the first aid kit. Anke does the poster and the WeChat group, but replies come through the site, not the group.",
        promises: [
          { who: "Mo", what: "count the fires and order the wood", seat: "catering" },
          { who: "Anke", what: "get the poster out by Friday", seat: "comms" },
        ],
      },
      {
        daysAgo: 6,
        title: "Second meeting",
        minutes: "Sixty-one people coming so far. Hire company chosen. Ice ordered for noon. Kruger Rands for the winning plank confirmed. Need two more braai masters who are not drinking.",
        promises: [{ who: "Sipho", what: "find two sober braai masters", seat: "safety" }],
      },
    ],
    doneRatio: 0.5,
    planBReady: 4,
    bought: 2,
    extraSteps: [{ seat: "programme", stage: "invite", title: "Confirm the three judges", note: "Respected, not competing, and not related to anyone with a plank.", dueDay: 10 }],
  },

  // 3. The day is tomorrow. A school fundraiser in Sydney, AUD. Everything bought, helpers rostered.
  {
    start: { name: "Spring Fair", type: "fundraiser", date: addDays(today, 1), place: "Hillside Primary, main oval", headcount: 300, purpose: "Raising $6,000 for new shelves in the school library, so every child has a book to take home.", target: 6000, currency: "AUD", hotWeather: true },
    seats: [
      { name: "Priya Raman", email: "priya@example.com", seat: "secretary" },
      { name: "Dave Collins", email: "dave@example.com", seat: "treasurer" },
      { name: "Megan Hughes", email: "megan@example.com", seat: "safety" },
      { name: "Tom Okafor", email: "tomo@example.com", seat: "ops" },
      { name: "Li Wei", email: "liwei@example.com", seat: "comms" },
      { name: "Jess Murray", email: "jess@example.com", seat: "catering" },
      { name: "Carlos Reyes", email: "carlos@example.com", seat: "programme" },
      { name: "Aisha Khan", email: "aisha@example.com", seat: "sponsorship" },
      { name: "Ben Taylor", email: "ben@example.com", seat: "volunteers" },
    ],
    suppliers: [
      { name: "Jumping Castles R Us", email: "castle@example.com", forWhat: "Two jumping castles, 9 to 3", seat: "programme", sent: true, quote: 640, reply: "Booked. Need a power point within 20 metres of each.", chosen: true },
      { name: "Oval Hire Co", email: "oval@example.com", forWhat: "Twelve market stalls with gazebos", seat: "ops", sent: true, quote: 1560, reply: "Confirmed. Setup from 6am.", chosen: true },
      { name: "Northside Butchers", email: "butcher@example.com", forWhat: "Four hundred sausages, three hundred rolls", seat: "catering", sent: true, quote: 980, reply: "Sorted. Collect Friday after 3.", chosen: true },
      { name: "Bunnings Hillside", email: "bunnings@example.com", forWhat: "a voucher for the raffle", seat: "sponsorship", kind: "sponsor", sent: true, reply: "Happy to give a $200 voucher. Please put our logo on the poster.", chosen: true },
      { name: "Café Verde", email: "verde@example.com", forWhat: "a coffee cart on the day", seat: "sponsorship", kind: "sponsor", sent: true, reply: "We will bring the cart and give the school 20 percent.", chosen: true },
    ],
    guests: Array.from({ length: 60 }, (_, i) => ({
      name: FAIR_NAMES[i % FAIR_NAMES.length] + (i >= FAIR_NAMES.length ? ` ${i}` : ""),
      email: `fair${i}@example.com`,
      party: [2, 3, 4, 2, 5][i % 5],
      coming: i % 10 === 9 ? null : true,
      paid: false,
    })),
    invited: true,
    spend: {
      "Food and drink to sell": { promised: 980, spent: 980 },
      "Hire, stalls, gazebos, tables": { promised: 1560, spent: 1560 },
      "Venue and permits": { spent: 120 },
      "Posters, signs, printing": { spent: 95 },
      "Entertainment and sound": { promised: 640, spent: 320 },
      "Raffle prizes bought": { budget: 150, spent: 150 },
      "Sponsorship in cash": { budget: 500, promised: 300, received: 300 },
      Entry: { budget: 1500 },
      "Food and drink sales": { budget: 3600 },
      Raffle: { budget: 1200, promised: 400, received: 400 },
      Donations: { budget: 500 },
    },
    meetings: [
      { daysAgo: 60, title: "Planning meeting one", minutes: "Target is $6,000 for the new library shelves. Twelve stalls. Two jumping castles. Ask Bunnings and Café Verde.", promises: [{ who: "Aisha", what: "ask Bunnings and Café Verde", seat: "sponsorship" }] },
      { daysAgo: 30, title: "Planning meeting two", minutes: "Stalls allocated. Roster half full. Poster approved. Cash and card on the day, Dave has the reader.", promises: [{ who: "Ben", what: "fill the roster by the 20th", seat: "volunteers" }] },
      { daysAgo: 3, title: "Final run-through", minutes: "Everything bought. Floats ready in eleven tins. Weather looks hot, extra water ordered. Helper briefing at 8.45.", promises: [] },
    ],
    doneRatio: 1,
    planBReady: 99,
    bought: 99,
  },

  // 4. On the day. A class reunion in Bath, GBP. Guests arriving.
  {
    start: { name: "Class of 1996", type: "reunion", date: today, place: "The Abbey Hotel, Bath", headcount: 70, purpose: "Thirty years since we left. One long lunch, a group photo, and the old photos on a wall.", target: null, currency: "GBP", hotWeather: false },
    seats: [
      { name: "Claire Whitfield", email: "claire@example.com", seat: "secretary" },
      { name: "Raj Patel", email: "raj@example.com", seat: "treasurer" },
      { name: "Emma Sørensen", email: "emma@example.com", seat: "programme" },
    ],
    suppliers: [
      { name: "The Abbey Hotel", email: "events@example.com", forWhat: "Private dining room, three course lunch for 70", seat: "catering", sent: true, quote: 2975, reply: "Confirmed at £42.50 a head. Room from 11.", chosen: true },
      { name: "Sam Lowe Photography", email: "sam@example.com", forWhat: "Two hours, group photo and candids", seat: "programme", sent: true, quote: 350, reply: "Yes. I will be there at 12.30 for the group shot.", chosen: true },
    ],
    guests: Array.from({ length: 66 }, (_, i) => ({
      name: REUNION_NAMES[i % REUNION_NAMES.length] + (i >= REUNION_NAMES.length ? ` ${i}` : ""),
      email: `class96_${i}@example.com`,
      party: i % 4 === 0 ? 2 : 1,
      coming: i % 8 === 7 ? false : true,
      paid: i % 8 !== 7,
      arrived: i % 8 !== 7 && i < 40,
    })),
    invited: true,
    spend: {
      "Lunch or dinner": { promised: 2975, spent: 1500 },
      Drinks: { promised: 900, spent: 0 },
      Venue: { budget: 0 },
      "Name tags, printing, photo wall": { spent: 48 },
      "Photographer, slideshow, music": { promised: 350, spent: 175 },
      "Ticket per person": { budget: 3850, promised: 3850, received: 3630 },
    },
    meetings: [
      { daysAgo: 120, title: "The three of us on a call", minutes: "Bath, the Abbey, a Saturday lunch. £55 a ticket covers food, a drink and the photographer. Claire finds people. Raj does the money. Emma does the slideshow.", promises: [{ who: "Claire", what: "find the missing twelve", seat: "comms" }] },
      { daysAgo: 14, title: "Final numbers", minutes: "Seventy-one coming. Eight can't. Slideshow has 140 photos. Group photo at 12.30 before anyone has had too much.", promises: [] },
    ],
    doneRatio: 1,
    planBReady: 99,
    bought: 99,
  },

  // 5. Closed. A department conference in Singapore, SGD. Report finished.
  {
    start: { name: "English Department PD Day", type: "conference", date: addDays(today, -21), place: "Xishan campus, Hall B", headcount: 45, purpose: "Every teacher leaves with one thing to try on Monday.", target: null, currency: "SGD", hotWeather: false },
    seats: [
      { name: "Amber Lee", email: "amber@example.com", seat: "secretary" },
      { name: "Umair Aslam", email: "umair@example.com", seat: "ops" },
      { name: "Wang Li Sha", email: "lisha@example.com", seat: "catering" },
    ],
    suppliers: [
      { name: "Campus Catering", email: "campus@example.com", forWhat: "Tea, coffee, lunch for 45", seat: "catering", sent: true, quote: 1350, reply: "Confirmed. Two tea breaks and a buffet lunch.", chosen: true },
      { name: "Dr Helen Marsh", email: "helen@example.com", forWhat: "Keynote, 45 minutes, on reading fluency", seat: "programme", sent: true, quote: 800, reply: "Delighted. I will need a clicker and HDMI.", chosen: true },
    ],
    guests: Array.from({ length: 44 }, (_, i) => ({
      name: PD_NAMES[i % PD_NAMES.length] + (i >= PD_NAMES.length ? ` ${i}` : ""),
      email: `pd${i}@example.com`,
      party: 1,
      coming: i % 15 === 14 ? false : true,
      paid: true,
      arrived: i % 15 !== 14,
    })),
    invited: true,
    spend: {
      "Venue and technology": { budget: 0, spent: 0 },
      "Tea, coffee, lunch": { promised: 1350, spent: 1350 },
      "Speaker fees and travel": { promised: 800, spent: 800 },
      "Printing, name tags, signs": { spent: 110 },
      "Delegate fees": { budget: 0, promised: 0, received: 0 },
    },
    meetings: [
      { daysAgo: 70, title: "Planning", minutes: "One sentence. Every teacher leaves with one thing to try on Monday. Helen Marsh for the keynote. Three workshops after lunch, teacher led.", promises: [{ who: "Amber", what: "book Helen and confirm her fee", seat: "programme" }] },
      { daysAgo: 18, title: "Wash-up", minutes: "Forty-one came. Coffee ran out at the first break, as Jollimo said it would. Feedback strong on the workshops, weak on the room temperature. Next year, more coffee and a warmer hall.", promises: [] },
    ],
    doneRatio: 999,
    planBReady: 99,
    bought: 99,
    closed: true,
  },

  // 6. Comped. A drama group's November show in Beijing, CNY. Early days, the fee waived by a code.
  {
    start: { name: "Three nights of Earnest", type: "show", date: addDays(today, 46), endDate: addDays(today, 48), place: "The black box theatre, Chaoyang", headcount: 80, purpose: "The Importance of Being Earnest, three nights, a cast of nine who have never done this before.", target: null, currency: "CNY", hotWeather: false, comped: true },
    seats: [
      { name: "Sean Walker", email: "sean@example.com", seat: "programme" },
      { name: "Ivy Zhang", email: "ivy@example.com", seat: "ops" },
    ],
    suppliers: [
      { name: "Chaoyang Black Box", email: "blackbox@example.com", forWhat: "The room for three show nights plus a tech day and a dress day", seat: "ops", sent: true, quote: 6000, reply: "Available. Get-in from 2pm on the tech day. Out by 11pm every night.", chosen: true },
      { name: "Beijing Stage Lighting", email: "lx@example.com", forWhat: "A lighting technician for the tech run, the dress and three nights", seat: "ops", sent: true },
    ],
    guests: Array.from({ length: 16 }, (_, i) => ({
      name: SHOW_NAMES[i],
      email: `show${i}@example.com`,
      party: [1, 2, 2, 1, 3, 2][i % 6],
    })),
    invited: false,
    spend: { "Venue hire, including tech and dress days": { promised: 6000 } },
    meetings: [
      { daysAgo: 6, title: "First production meeting", minutes: "Earnest it is. Public domain, so no licence to pay for. Nine parts, nine actors, everyone doubles as crew. Ivy runs the room and the set. Sean directs. Rehearsals Tuesday and Thursday evenings, Sunday afternoons.", promises: [{ who: "Ivy", what: "confirm the black box dates in writing", seat: "ops" }, { who: "Sean", what: "send the rehearsal schedule to everyone", seat: "programme" }] },
    ],
    doneRatio: 0.3,
    planBReady: 0,
    bought: 0,
  },
];

async function seedOne(ex: Example, accountId: string) {
  const store = await getStore();
  const existing = await store.list("events", { accountId });
  if (existing.find((e) => e.name === ex.start.name)) {
    console.log(`skip   ${ex.start.name} (already there)`);
    return;
  }
  const event = await stampEvent({ ...ex.start, accountId });
  const stamp = t();

  // Seats
  const seats = await store.list("seats", { eventId: event.id });
  for (const p of ex.seats) {
    const person = await store.insert("people", { id: newId(), eventId: event.id, name: p.name, email: p.email, phone: "", role: "seat", userId: null, token: newToken(), createdAt: stamp });
    const seat = seats.find((s) => s.key === p.seat);
    if (seat) {
      await store.update("seats", seat.id, { personIds: [...seat.personIds, person.id], mode: "in_house" });
      seat.personIds.push(person.id);
      const desc = seatDescription(seat.key);
      await store.insert("messages", msg(event, "seat", p.name, p.email, `${event.name}. You are ${desc.name.toLowerCase()}.`, `Hello ${p.name.split(" ")[0]},\n\nJoe has put you in the ${desc.name.toLowerCase()} seat for ${event.name} on ${longDate(event.date)}.\n\nHere is the job in plain words. ${desc.job}\n\nSign in with this email and the event is yours to see. No password.\n\nJollimo`, `${appUrl()}/login`, ago(50)));
    }
  }

  // Suppliers
  for (const s of ex.suppliers) {
    const sup: Supplier = {
      id: newId(),
      eventId: event.id,
      seatKey: s.seat,
      kind: s.kind ?? "supplier",
      name: s.name,
      email: s.email,
      forWhat: s.forWhat,
      briefText: s.kind === "sponsor" ? sponsorBrief(event.name, longDate(event.date), event.place, event.headcount, event.purpose, s.forWhat) : defaultBrief(event.name, longDate(event.date), event.place, event.headcount, s.forWhat),
      briefSentAt: s.sent ? ago(30) : null,
      replyText: s.reply ?? "",
      repliedAt: s.reply ? ago(26) : null,
      quote: s.quote ?? null,
      chosen: s.chosen ?? false,
      token: newToken(),
      createdAt: stamp,
    };
    await store.insert("suppliers", sup);
    if (s.sent) await store.insert("messages", msg(event, "brief", s.name, s.email, `${event.name}. A quote, please.`, `Hello ${s.name},\n\n${sup.briefText}\n\nReply on the link below. It takes a minute and it lands straight with the organiser.\n\nJollimo, for the ${event.name} committee`, `${appUrl()}/r/${sup.token}`, ago(30)));
    if (s.reply) await store.insert("messages", { ...msg(event, "reply", s.name, s.email, `${s.name} replied${s.quote ? `, quote ${s.quote}` : ""}`, s.reply, null, ago(26)), direction: "in" });
  }

  // Guests
  const page = `${appUrl()}/p/${event.publicToken}`;
  const guests: Guest[] = ex.guests.map((g) => ({
    id: newId(),
    eventId: event.id,
    name: g.name,
    email: g.email,
    partySize: g.party ?? 1,
    invitedAt: ex.invited ? ago(21) : null,
    repliedAt: ex.invited && g.coming !== null && g.coming !== undefined ? ago(15) : null,
    coming: ex.invited ? (g.coming ?? null) : null,
    note: g.note ?? "",
    paid: g.paid ?? false,
    arrivedAt: g.arrived ? ago(0) : null,
    token: newToken(),
    createdAt: stamp,
  }));
  await store.insertMany("guests", guests);
  if (ex.invited) {
    for (const g of guests.slice(0, 6)) {
      await store.insert("messages", msg(event, "invite", g.name, g.email, `You are invited. ${event.name}`, `Hello ${g.name.split(" ")[0]},\n\nYou are invited to ${event.name} on ${longDate(event.date)}${event.place ? ` at ${event.place}` : ""}.\n\nEverything you need to know is on the event page, and you can say yes or no there in one click.\n\nJollimo`, `${page}?g=${g.token}`, ago(21)));
    }
    for (const g of guests.filter((x) => x.coming === true).slice(0, 4)) {
      await store.insert("messages", { ...msg(event, "reply", g.name, g.email, `${g.name} is coming`, `Coming, ${g.partySize} of them.${g.note ? ` ${g.note}` : ""}`, null, ago(15)), direction: "in" });
    }
    await store.update("events", event.id, { isLive: true, trialState: "paid" });
    const fee = await store.findOne("fees", { eventId: event.id });
    if (fee) await store.update("fees", fee.id, { status: "charged", chargedAt: ago(21) });
    const feeLine = await store.findOne("money_lines", { eventId: event.id, isFee: true });
    if (feeLine) await store.update("money_lines", feeLine.id, { spent: feeLine.budget });
  }

  // Money
  const lines = await store.list("money_lines", { eventId: event.id });
  for (const [title, v] of Object.entries(ex.spend)) {
    const line = lines.find((l) => l.title === title);
    if (!line) {
      console.warn(`  no money line called "${title}" on ${event.name}`);
      continue;
    }
    await store.update("money_lines", line.id, {
      budget: v.budget ?? line.budget,
      promised: v.promised ?? line.promised,
      spent: v.spent ?? line.spent,
      received: v.received ?? line.received,
    });
  }

  // Steps
  const steps = await store.list("steps", { eventId: event.id });
  for (const s of steps) {
    const threshold = ex.doneRatio > 1 ? -999 : Math.max(daysToGo(event.date), 1) * ex.doneRatio;
    if (s.dueDay >= threshold) await store.update("steps", s.id, { done: true, doneAt: ago(Math.max(0, daysToGo(event.date) - s.dueDay)) });
  }
  if (ex.invited) {
    for (const s of steps.filter((x) => x.stepKey === "invitations-sent" || x.stepKey === "gone-live" || x.stepKey === "guest-list-built" || x.stepKey === "budget-approved" || x.stepKey === "budget-reviewed" || x.stepKey === "purpose-written")) {
      await store.update("steps", s.id, { done: true, doneAt: ago(20) });
    }
  }
  for (const e of ex.extraSteps ?? []) {
    await store.insert("steps", { id: newId(), eventId: event.id, seatKey: e.seat as Step["seatKey"], stage: e.stage, title: e.title, note: e.note, dueDay: e.dueDay, done: false, doneAt: null, doneByUserId: null, source: "hand", link: null, stepKey: null, decision: "", createdAt: stamp });
  }

  // Meetings and promises
  for (const m of ex.meetings) {
    const meeting = await store.insert("meetings", {
      id: newId(),
      eventId: event.id,
      date: addDays(today, -m.daysAgo),
      title: m.title,
      agenda: ["Where we are on the path", "Money", "Seats", "Suppliers", "Guests", "What goes wrong", "Anything else", "Who does what before next time"],
      minutes: m.minutes,
      promises: [],
      createdAt: ago(m.daysAgo),
    });
    const promises = [];
    for (const p of m.promises) {
      const done = m.daysAgo > 10;
      const step = await store.insert("steps", {
        id: newId(),
        eventId: event.id,
        seatKey: p.seat as Step["seatKey"],
        stage: "plan",
        title: `${p.who} to ${p.what}`,
        note: `Promised at ${m.title} on ${longDate(addDays(today, -m.daysAgo))}.`,
        dueDay: Math.max(1, daysToGo(event.date) + m.daysAgo - 7),
        done,
        doneAt: done ? ago(m.daysAgo - 5) : null,
        doneByUserId: null,
        source: "meeting",
        link: null,
        stepKey: null,
        decision: "",
        createdAt: ago(m.daysAgo),
      });
      promises.push({ who: p.who, what: p.what, stepId: step.id });
    }
    await store.update("meetings", meeting.id, { promises });
  }

  // Plan B and shopping
  const planB = await store.list("plan_b", { eventId: event.id });
  for (const p of planB.slice(0, ex.planBReady)) await store.update("plan_b", p.id, { ready: true });
  const shopping = await store.list("shopping_lines", { eventId: event.id });
  for (const l of shopping.slice(0, ex.bought)) await store.update("shopping_lines", l.id, { bought: true });

  if (ex.closed) await store.update("events", event.id, { closedAt: ago(14) });

  console.log(`seeded ${event.name}  ${event.currency}  ${event.date}  ${appUrl()}/e/${event.id}`);
}

function msg(event: Event, kind: Message["kind"], toName: string, toEmail: string, subject: string, body: string, link: string | null, createdAt: string): Message {
  return { id: newId(), eventId: event.id, kind, direction: "out", toName, toEmail, subject, body, link, status: "logged", providerId: null, createdAt };
}

// Six example events must never land in a live database by accident.
// The store resolves to Supabase whenever SUPABASE_URL is set, and it is set on the
// machine you deploy from, so `npm run seed` would quietly write them into production.
// There is no unseed: `npm run reset` only clears the local .data folder.
function guardProduction() {
  if (mode() !== "supabase") return;
  if (process.env.SEED_ALLOW_PRODUCTION === "1") return;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "(not set)";
  console.error(
    [
      "",
      "Refusing to seed.",
      "",
      "The data layer is pointed at Supabase, so this would write six example events",
      "into a real database, where anyone using the site would see them:",
      "",
      `  ${url}`,
      "",
      "If that is a throwaway project, say so and try again:",
      "",
      "  PowerShell:  $env:SEED_ALLOW_PRODUCTION=1; npm run seed",
      "  bash:        SEED_ALLOW_PRODUCTION=1 npm run seed",
      "",
      "If it is production, stop. There is no unseed.",
      "",
    ].join("\n"),
  );
  process.exit(1);
}

async function main() {
  guardProduction();
  const acc = await account();
  console.log(`Seeding six example events for ${acc.email}`);
  for (const ex of EXAMPLES) await seedOne(ex, acc.id);
  console.log("Done. Open the site and they are under Your events.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
