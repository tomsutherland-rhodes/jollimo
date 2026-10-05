import type { Currency, Event, EventTypeKey, Fee, MoneyLine, PlanB, RunningOrderItem, Seat, SeatKey, Step } from "@/lib/types";
import { CORE_SEATS, SEAT_KEYS } from "@/lib/types";
import { CURRENCY_FACTOR, FEE_FLAT_SGD, knowledgeFor, roundMoney, tierFor } from "@/lib/knowledge";
import { addMinutes, daysToGo } from "@/lib/dates";
import { getStore, newId, newToken, now } from "@/lib/store";
import { shoppingFromRules } from "@/lib/quantities";
import { convertFee } from "@/lib/rates";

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
}

export async function stampEvent(input: StartInput): Promise<Event> {
  const store = await getStore();
  const k = knowledgeFor(input.type);
  const t = now();
  const tier = tierFor(input.headcount);

  const event: Event = {
    id: newId(),
    accountId: input.accountId,
    name: input.name.trim(),
    type: input.type,
    date: input.date,
    place: input.place.trim(),
    headcount: input.headcount,
    purpose: input.purpose.trim(),
    target: input.target,
    currency: input.currency,
    // Both are the organiser's to publish later, from Change the basics.
    rsvpBy: null,
    startTime: null,
    hotWeather: input.hotWeather,
    feeTier: tier,
    comped: Boolean(input.comped),
    icon: k.icon,
    header: "",
    headerFocus: 50,
    trialState: input.comped ? "paid" : "trial",
    isLive: false,
    closedAt: null,
    publicToken: newToken(),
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
    .map((s) => {
      const preDone =
        (s.stage === "start" && s.title.startsWith("Name the event")) ||
        (s.title.startsWith("Write down what the money is for") && Boolean(input.purpose.trim()));
      return {
        id: newId(),
        eventId: event.id,
        seatKey: s.seat,
        stage: s.stage,
        title: s.title,
        note: s.note,
        dueDay: s.dueDay > 0 ? Math.max(1, Math.round(s.dueDay * squeeze)) : s.dueDay,
        done: preDone,
        doneAt: null,
        // Whoever started the event is the one who named it and said what the money is for.
        doneByUserId: preDone ? input.accountId : null,
        source: "template",
        link: s.link ?? null,
        decision: "",
        createdAt: t,
      };
    });
  await store.insertMany("steps", steps);

  // Money. Templates are in Singapore dollar sized numbers. Scaled to Joe's currency.
  const factor = CURRENCY_FACTOR[event.currency];
  const feeSGD = FEE_FLAT_SGD;
  // Live rate for the fee, so S$50 shows as the right amount in any currency
  const feeConverted = event.currency === "SGD" ? feeSGD : await convertFee(feeSGD, event.currency);
  const lines: MoneyLine[] = k.budget
    .filter((b) => on.has(b.seat))
    .map((b) => {
      const isFee = b.title === "Jollimo event fee";
      const raw = isFee ? (event.comped ? 0 : feeConverted) : (b.fixed ?? 0) * factor + (b.perHead ?? 0) * factor * event.headcount;
      return {
        id: newId(),
        eventId: event.id,
        seatKey: b.seat,
        title: isFee && event.comped ? "Jollimo event fee, waived" : b.title,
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

  const fee: Fee = {
    id: newId(),
    eventId: event.id,
    tier,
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
      problem: w.problem,
      spare: w.spare,
      planB: w.planB,
      ready: false,
      createdAt: t,
    }));
  await store.insertMany("plan_b", wrong);

  // A first running order.
  const ro: RunningOrderItem[] = k.runningOrder
    .filter((r) => on.has(r.who) && !(k.omitBase ?? []).some((o) => r.what.startsWith(o)))
    .sort((a, b) => a.offsetMinutes - b.offsetMinutes)
    .map((r, i) => ({
      id: newId(),
      eventId: event.id,
      time: addMinutes(k.startTime, r.offsetMinutes),
      what: r.what,
      who: r.who,
      phase: r.phase,
      sortKey: i,
      createdAt: t,
    }));
  await store.insertMany("running_order", ro);

  return event;
}
