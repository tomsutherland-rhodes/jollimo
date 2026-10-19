import { DEFAULT_COPY } from "./copy";
import { dayCost, dayTotalOf, scopedParticipantIds } from "./money";
import { rosterFor, scopeFor } from "./sets";
import type {
  DateStyle,
  Owner,
  Trip,
  TripCategory,
  TripDay,
  TripPack,
} from "./types";
import {
  MS_DAY,
  MONTHS,
  MONTHS_SHORT,
  WEEKDAYS,
  deepMerge,
  escapeHtml,
  ordinal,
  utcDate,
} from "./util";

// The trip facade: everything derived from a pack, in one place.
//
// A port of buildTrip() from the prototype's engine/engine.js, kept structurally identical so the
// two can be compared line by line while the port is still fresh. The one deliberate difference is
// that the prototype's getters (`days`, `nights`, `people`, the totals) are computed once here,
// because nothing mutates a pack after it is defined.

/**
 * Used when a pack names no categories of its own.
 *
 * Six rather than four: the prototype's default carried Activities and Transport separately, and
 * the difference between them is the difference between a museum ticket and a train ticket.
 */
export const DEFAULT_CATEGORIES: TripCategory[] = [
  { id: "flights", label: "Flights", color: "#12212e", source: "flights" },
  { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
  { id: "food", label: "Food & drink", color: "#d9a441" },
  { id: "activity", label: "Activities", color: "#e2603f" },
  { id: "transport", label: "Transport", color: "#5b7fa6" },
  { id: "buffer", label: "Buffer", color: "#8ea1b1", source: "buffer" },
];

export function buildTrip(pack: TripPack): Trip {
  const slug = pack.slug;
  const name = pack.name || "Trip";
  // The person the trip is "for", when the pack names one. Falling back to the literal word "friend"
  // put "A TRIP FOR FRIEND" at the top of every plan that had not named anybody — a template showing
  // through on the first line a reader meets. "us" is true of every trip this app makes, and reads as
  // English in the deck's own sentence: "A trip for us".
  const friendName = pack.friendName || "us";

  // Who is coming, and who the money is divided between.
  //
  // The roster is the canonical list, and sets.ts is the one place that answers what it is: the
  // stored participants when the plan has them, and anonymous slots for the headcount when it does
  // not. A legacy pack therefore costs exactly what it always cost — one id each — while a pack that
  // names people, and narrows them with `party`, divides only between those.
  //
  // A pack that names nobody is nobody rather than two: the old floor of one friend meant an event
  // for one person counted as two, and with shared costs divided between them, that halved the price
  // of every room.
  const participants = rosterFor(pack);
  const participantIds = participants.map((person) => person.id);
  const scope = scopeFor(pack);
  const you = pack.you === 0 ? 0 : 1;
  const people = scope.partyIds.length;
  const friends = Math.max(0, people - (you ? 1 : 0));

  // The trip length comes from the data, so the header can never disagree with the itinerary.
  const allDays = Array.isArray(pack.days) ? pack.days : [];
  const dayCount = pack.dayCount
    ? Math.max(1, Math.min(pack.dayCount, allDays.length))
    : allDays.length;
  const days = allDays.slice(0, dayCount);

  // The tray. Carried through so the board can draw it, and read by nothing else: a block nobody has
  // placed is on no day, so it is in no total. See the pool's comment in types.ts.
  const pool = Array.isArray(pack.pool) ? pack.pool : [];

  const year = pack.year || new Date().getFullYear();
  const startDate = utcDate(year, pack.startMonth || 1, pack.startDay || 1);
  const endDate = new Date(startDate.getTime() + Math.max(0, dayCount - 1) * MS_DAY);
  const totalDays = dayCount;
  const nights = Math.max(0, dayCount - 1);

  const rangeShort =
    MONTHS_SHORT[startDate.getUTCMonth()] +
    " " +
    startDate.getUTCDate() +
    " \u2013 " +
    MONTHS_SHORT[endDate.getUTCMonth()] +
    " " +
    endDate.getUTCDate() +
    ", " +
    year;

  const dateForDay = (n: number) => new Date(startDate.getTime() + (n - 1) * MS_DAY);

  const fmt = (d: Date, style?: DateStyle): string => {
    switch (style) {
      case "long":
        return WEEKDAYS[d.getUTCDay()] + ", " + MONTHS[d.getUTCMonth()] + " " + ordinal(d.getUTCDate());
      case "medium":
        return WEEKDAYS[d.getUTCDay()].slice(0, 3) + " " + MONTHS_SHORT[d.getUTCMonth()] + " " + d.getUTCDate();
      case "short":
        return MONTHS_SHORT[d.getUTCMonth()] + " " + d.getUTCDate();
      case "weekday":
        return WEEKDAYS[d.getUTCDay()];
      case "iso":
      default:
        return d.toISOString().slice(0, 10);
    }
  };

  const cur = pack.currency || {};
  const symbol = cur.symbol || "";
  const currencyName = cur.name || cur.code || "";

  // Money is per person everywhere, and it is formatted for reading: thousands separated, no
  // trailing .00, and a dash rather than a minus for a negative.
  const money = (n: number | string | null | undefined): string => {
    const v = Math.round((Number(n) || 0) * 100) / 100;
    const neg = v < 0;
    const abs = Math.abs(v);
    let str = abs % 1 === 0 ? String(abs) : abs.toFixed(2);
    str = str.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "\u2013" : "") + symbol + str;
  };

  const bud = pack.budget || {};
  const target = Number(bud.targetPerPerson) || 0;
  const flightsPerPerson = Number(bud.flightsPerPerson) || 0;
  const bufferPerDay = Number(bud.bufferPerDay) || 0;
  const categories =
    Array.isArray(bud.categories) && bud.categories.length ? bud.categories : DEFAULT_CATEGORIES;

  const catById: Record<string, TripCategory> = {};
  categories.forEach((c) => {
    catById[c.id] = c;
  });
  // Where an item's cost lands when neither its `cat` nor its `kind` names a real category.
  const defaultCat = (categories.filter((c) => !c.source)[0] || categories[0]).id;

  // What a day costs one person, with anything shared divided and the daily buffer included.
  //
  // money.ts decides both halves of that, not this file: a room entered as its whole price must not
  // be counted once per head here and once again on the budget page. This used to be its own copy of
  // the arithmetic, and the copy is how the two pages came to disagree.
  //
  // The buffer is in here because the budget page's day-by-day figure has always included it, and
  // leaving it out here made the same day cost two different amounts on two pages of the same trip.
  // The trip total was right either way — it adds the buffer for the whole trip separately — which is
  // exactly why nobody noticed.
  const dayTotal = (day: TripDay): number => dayCost(day, scope) + bufferPerDay;

  // WHAT ONE PERSON PAYS, for being on everything. A block's share is divided between the people it is
  // for and nobody else — see money.ts — so this is exactly somebody's bill if they are on all of it,
  // and an upper bound (a budget, which is what this is) for anybody who is not.
  const perPerson = Math.round(flightsPerPerson + days.reduce((sum, d) => sum + dayTotal(d), 0));

  // AND WHAT THE TRIP COSTS ALTOGETHER, summed rather than multiplied back up. There is no group
  // account to multiply: every block at its whole price, the rooms, flights for whoever is flying, and
  // the buffer for each person each day. This used to be `perPerson × people`, which was only right
  // while the per-person figure was an equal split of everybody's spending; the moment a cost belongs
  // to the people it names, the sum is the truth and the product is a fiction that happens to cancel.
  const flyingIds = scopedParticipantIds(scope.partyIds, pack.budget?.flightsParticipants);
  const totalGroup = Math.round(
    flightsPerPerson * flyingIds.length +
      days.reduce((sum, day) => sum + dayTotalOf(day, scope) + bufferPerDay * people, 0),
  );
  const perPersonPerDay = totalDays ? Math.round(perPerson / totalDays) : 0;
  const underOver = target - perPerson;

  const copy = deepMerge(DEFAULT_COPY, pack.copy);

  const tokens: Record<string, string> = {
    name,
    friend: friendName,
    slug,
    // What this kind of event calls itself: "trip", "party", "braai", "visit". Copy that wants a noun
    // says {thing}; copy that has no good noun in it says nothing and uses plain words instead.
    thing: copy.words.thing,
    days: String(totalDays),
    nights: String(nights),
    // The same numbers with their noun attached. A one-day event was reading "1 days, 0 nights" on the
    // line under its own title — on a brand-new event, which is the first screen anybody sees. A deck
    // that wants the bare number still has {days} and {nights}; these are for the sentence that follows
    // the number with a word.
    daysWord: totalDays === 1 ? "day" : "days",
    nightsWord: nights === 1 ? "night" : "nights",
    people: String(people),
    friendCount: String(friends),
    from: pack.fromCity || "",
    to: pack.toCity || "",
    range: rangeShort,
    year: String(year),
    symbol,
    currencyName,
    buffer: money(bufferPerDay),
    target: money(target),
    categories: String(categories.length),
  };

  const t = (str: string | null | undefined): string => {
    if (str == null) return "";
    return String(str).replace(/\{(\w+)\}/g, (m, key: string) =>
      Object.prototype.hasOwnProperty.call(tokens, key) ? escapeHtml(tokens[key]) : m,
    );
  };

  const ownerLabel = (owner?: Owner): string | null => {
    if (owner === "shared") return "one between you";
    if (owner === "you") return you ? "you" : null;
    if (owner === "friend") return friendName;
    return null; // "all" — and anything a pack got wrong, which reads as no owner rather than a lie
  };

  return {
    pack,
    slug,
    name,
    friendName,
    tagline: pack.tagline || "",

    friends,
    you,
    people,
    participants,
    participantIds,

    allDays,
    days,
    pool,
    dayCount,
    totalDays,
    nights,

    year,
    startDate,
    endDate,
    rangeShort,

    dateForDay,
    fmt,

    symbol,
    currencyName,
    money,

    target,
    flightsPerPerson,
    bufferPerDay,
    categories,
    catById,
    defaultCat,

    dayTotal,
    perPerson,
    totalGroup,
    perPersonPerDay,
    underOver,

    copy,
    t,
    ownerLabel,
  };
}
