import type { Currency, Event, EventTypeKey, Fee, MoneyLine, PlanB, RunningOrderItem, Seat, SeatKey, Step } from "@/lib/types";
import { CORE_SEATS, SEAT_KEYS } from "@/lib/types";
import { CURRENCY_FACTOR, FEE_FLAT_SGD, knowledgeFor, roundMoney } from "@/lib/knowledge";
import { addMinutes, daysToGo } from "@/lib/dates";
import { getStore, newId, newToken, now } from "@/lib/store";
import { shoppingFromRules } from "@/lib/quantities";
import { convertFee } from "@/lib/rates";
import { fillPeople } from "@/lib/words";

// Joe says what the event is. Jollimo's knowledge stamps it. From then on it is Joe's own.

export interface StartInput {
  accountId: string;
  name: string;
  type: EventTypeKey;
  date: string;
  place: string;
  headcount: number;
  purpose: string;
  target: number | null;
  currency: Currency;
  hotWeather: boolean;
  comped?: boolean; // the fee is waived, by a code
  /** For an event that runs over more than one day. The last of them. */
  endDate?: string | null;
  /** The committee said, while making the event, that it is not selling tickets. Then the jobs that
   *  only exist to sell them are never stamped at all, and the ticketing page never appears. */
  notSellingTickets?: boolean;
}

export async function stampEvent(input: StartInput): Promise<Event> {
  const store = await getStore();
  const k = knowledgeFor(input.type);
  const t = now();
  // The gathering's own words, filled into the copy Jollimo writes. A template says "{people}" and a
  // wedding reads "Build the guest list" where a trip reads "Build the travellers list". The advice
  // stays specific to the kind of gathering; only the word for the people changes. See lib/words.ts.
  const say = (text: string) => fillPeople(text, input.type);

  const event: Event = {
    id: newId(),
    accountId: input.accountId,
    name: input.name.trim(),
    type: input.type,
    date: input.date,
    // Only mentioned when there is one, so an ordinary one-day event never writes this column and
    // creating an event cannot fail over a migration that has not been run.
    ...(input.endDate ? { endDate: input.endDate } : {}),
    place: input.place.trim(),
    headcount: input.headcount,
    purpose: input.purpose.trim(),
    target: input.target,
    currency: input.currency,
    // Both are the organiser's to publish later, from Change the basics.
    rsvpBy: null,
    startTime: null,
    hotWeather: input.hotWeather,
    comped: Boolean(input.comped),
    icon: k.icon,
    header: "",
    headerFocus: 50,
    trialState: input.comped ? "paid" : "trial",
    isLive: false,
    closedAt: null,
    publicToken: newToken(),
    // The calendar address is made when somebody first wants to share it, not for every event
    // whether or not anyone subscribes. It is also why creating an event never depends on the
    // calendar column existing: an insert that never mentions it cannot fail over it.
    calendarToken: null,
    // A trip, a private party, anything where people pay the organiser directly: ticketing is off
    // from the first moment, so there is no page in the navbar to wonder about. Written only when it
    // is set, so an event that does sell tickets never mentions the column.
    ...(input.notSellingTickets ? { ticketingOff: true } : {}),
    createdAt: t,
  };
  await store.insert("events", event);

  // Seats. Every seat exists. The ones this event type does not need are switched off.
  const on = new Set<SeatKey>([...CORE_SEATS, ...k.extraSeats]);
  const seats: Seat[] = SEAT_KEYS.map((key) => ({
    id: newId(),
    eventId: event.id,
    key,
    personIds: [],
    mode: on.has(key) ? "in_house" : "off",
    name: null,
    createdAt: t,
  }));
  await store.insertMany("seats", seats);

  // Steps. If the event is closer than the templates assume, the due days are squeezed to fit.
  const toGo = Math.max(daysToGo(event.date), 1);
  const maxDue = Math.max(...k.steps.map((s) => s.dueDay));
  const squeeze = toGo < maxDue ? toGo / maxDue : 1;
  const steps: Step[] = k.steps
    .filter((s) => on.has(s.seat))
    // A committee that is not selling tickets never gets the job of setting up a ticket shop, in the
    // same way it never gets a shop. The kinds that carry such a job are the gala, the festival and
    // the show; for those, this is the difference between a plan with four irrelevant jobs in it and
    // one without.
    .filter((s) => !(input.notSellingTickets && s.link === "ticketing"))
    .map((s) => {
      // Two steps are already done the moment the event exists: the name and the date came from
      // the form, and the purpose did if it was filled in. Matched by their stable keys, so the
      // wording of either can be edited without the check quietly stopping.
      const preDone =
        s.key === "event-named" ||
        (s.key === "purpose-written" && Boolean(input.purpose.trim()));
      return {
        id: newId(),
        eventId: event.id,
        seatKey: s.seat,
        stage: s.stage,
        title: say(s.title),
        note: say(s.note),
        dueDay: s.dueDay > 0 ? Math.max(1, Math.round(s.dueDay * squeeze)) : s.dueDay,
        done: preDone,
        doneAt: null,
        // Whoever started the event is the one who named it and said what the money is for.
        doneByUserId: preDone ? input.accountId : null,
        source: "template",
        stepKey: s.key ?? null,
        link: s.link ?? null,
        decision: "",
        createdAt: t,
      };
    });
  await store.insertMany("steps", steps);

  // Money. Templates are in Singapore dollar sized numbers. Scaled to Joe's currency.
  const factor = CURRENCY_FACTOR[event.currency];
  // One fee for every event, in Singapore dollars. The budget line shows the same fee in
  // the event's own currency, at the live rate, so a rand or yuan budget adds up.
  const feeSGD = FEE_FLAT_SGD;
  const feeConverted = event.currency === "SGD" ? feeSGD : await convertFee(feeSGD, event.currency);
  // The line says which currency the fee is really charged in. On its own, a budget of ¥260 on a
  // yuan event reads as "the fee is ¥260"; it is S$50, converted. Two events stamped before the
  // conversion existed ended up reading as ¥50, which is what this is here to stop.
  const feeTitle = `Jollimo event fee (S$${feeSGD})`;
  const lines: MoneyLine[] = k.budget
    .filter((b) => on.has(b.seat))
    .map((b) => {
      const isFee = b.title === "Jollimo event fee";
      const raw = isFee ? (event.comped ? 0 : feeConverted) : (b.fixed ?? 0) * factor + (b.perHead ?? 0) * factor * event.headcount;
      return {
        id: newId(),
        eventId: event.id,
        seatKey: b.seat,
        title: isFee ? (event.comped ? `${feeTitle}, waived` : feeTitle) : b.title,
        direction: b.direction,
        budget: isFee ? Math.round(raw) : roundMoney(raw),
        promised: isFee ? Math.round(raw) : 0,
        spent: 0,
        received: 0,
        isFee,
        isSpare: b.isSpare ?? false,
        createdAt: t,
      };
    });
  await store.insertMany("money_lines", lines);

  // Jollimo's fee is charged in Singapore dollars. Its line is stamped with the converted figure, so
  // that a budget in another currency still adds up while it is the only line in that currency, and
  // then it says what it is: S$50, in SGD.
  //
  // Best effort on purpose. The column arrives with migration 0029, and creating an event must never
  // fail over it: if it is not there, the converted figure stands, which is exactly what it was
  // before. A comped event's fee is waived, so only the currency is said and the 0 stays a 0.
  const feeLine = lines.find((l) => l.isFee);
  if (feeLine && event.currency !== "SGD") {
    try {
      await store.update("money_lines", feeLine.id, event.comped ? { currency: "SGD" } : { currency: "SGD", budget: feeSGD, promised: feeSGD });
    } catch {
      // Leave the converted number. It is what the budget was built on until now.
    }
  }

  const fee: Fee = {
    id: newId(),
    eventId: event.id,
    amount: event.comped ? 0 : feeSGD,
    currency: "SGD",
    agreedAt: t,
    chargedAt: null,
    status: event.comped ? "waived" : "agreed",
    stripePaymentIntentId: null,
    failure: null,
    createdAt: t,
  };
  await store.insert("fees", fee);

  // Shopping list from the quantity rules.
  await store.insertMany(
    "shopping_lines",
    shoppingFromRules(event, k.quantities.filter((q) => on.has(q.seat))),
  );

  // What goes wrong.
  const wrong: PlanB[] = k.wrong
    .filter((w) => on.has(w.seat))
    .map((w) => ({
      id: newId(),
      eventId: event.id,
      seatKey: w.seat,
      problem: say(w.problem),
      spare: say(w.spare),
      planB: say(w.planB),
      ready: false,
      createdAt: t,
    }));
  await store.insertMany("plan_b", wrong);

  // A first running order.
  const ro: RunningOrderItem[] = k.runningOrder
    .filter((r) => on.has(r.who) && !(k.omitBase ?? []).some((o) => r.what.startsWith(o)))
    // By day first, then by time: a weekend away is several days of activities and sorting on the
    // offset alone would interleave Saturday morning with Friday afternoon.
    .sort((a, b) => (a.day ?? 1) - (b.day ?? 1) || a.offsetMinutes - b.offsetMinutes)
    .map((r, i) => ({
      id: newId(),
      eventId: event.id,
      time: addMinutes(k.startTime, r.offsetMinutes),
      what: say(r.what),
      who: r.who,
      phase: r.phase,
      sortKey: i,
      // Each of these is written only when it has something in it, so a one-day event never mentions
      // the columns and creating an event cannot fail over a migration that has not been run.
      ...(r.day && r.day > 1 ? { day: r.day } : {}),
      ...(r.note ? { note: say(r.note) } : {}),
      ...(r.place ? { place: r.place } : {}),
      ...(r.signup ? { signup: true } : {}),
      createdAt: t,
    }));
  await store.insertMany("running_order", ro);

  return event;
}
