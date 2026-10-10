import type { Trip } from "./types";

// Turning the day list into the shapes a reader wants: the route, the city bands, and the one-line
// summary of the trip. Ported from the prototype's engine/pages.js.
//
// All of these exist because "the days array" is not how anybody thinks about a trip. You think in
// cities and in nights, and a travel day belongs to the city you arrive in rather than the one you
// left — which is the single rule that makes the summary honest.

/** Map a lodging place name back to its city, so a travel day counts as where you sleep. */
export function cityOfPlace(T: Trip): Record<string, string> {
  const map: Record<string, string> = {};
  (T.pack.stays || []).forEach((s) => {
    map[s.place] = s.city ?? "";
  });
  return map;
}

/** "Day 3" or "Days 3–6" for a city across its consecutive run of days. */
export function citySpan(T: Trip, city: string): string {
  let first: number | null = null;
  let last: number | null = null;
  T.days.forEach((day, i) => {
    if (day.city === city) {
      if (first === null) first = i + 1;
      last = i + 1;
    }
  });
  if (first === null) return "";
  if (first === last) return "Day " + first;
  return "Days " + first + "\u2013" + last;
}

export interface RouteStop {
  place: string;
  when: string;
  tone: "coral" | "teal" | "sand";
  detail: string;
}

/**
 * The route as stops rather than days: consecutive days in the same city collapse into one card,
 * so a ten-day trip reads as three or four places.
 */
export function buildRouteStops(T: Trip): RouteStop[] {
  const stops: { place: string; from: number; to: number }[] = [];
  let lastCity: string | null = null;

  T.days.forEach((day, i) => {
    if (day.city !== lastCity) {
      stops.push({ place: day.city, from: i + 1, to: i + 1 });
      lastCity = day.city;
    } else {
      stops[stops.length - 1].to = i + 1;
    }
  });

  const tones: RouteStop["tone"][] = ["coral", "teal", "sand"];
  return stops.map((s, i) => ({
    place: s.place,
    when: s.from === s.to ? "Day " + s.from : "Days " + s.from + "\u2013" + s.to,
    tone: tones[i % tones.length],
    detail: s.from === s.to ? "One night" : s.to - s.from + 1 + " days here",
  }));
}

/**
 * The trip in one sentence: "Days 1–4 in Lisbon, Days 5–6 in Sintra and Days 7–9 in Porto."
 *
 * Grouped by city AND by where you sleep, which is the point. A day trip to Sintra while sleeping
 * in Lisbon is its own group, so "5 days in Porto" can never silently swallow a Douro Valley day.
 */
export function tripSummary(T: Trip): string {
  const lookup = cityOfPlace(T);
  const groups: { label: string; base: string; from: number; to: number }[] = [];

  T.days.forEach((d, i) => {
    const n = i + 1;
    const base = lookup[d.lodging && d.lodging.place ? d.lodging.place : ""] || d.city;
    const last = groups[groups.length - 1];
    if (last && last.label === d.city && last.base === base) {
      last.to = n;
    } else {
      groups.push({ label: d.city, base, from: n, to: n });
    }
  });

  // Two runs of the same city either side of a day trip are one stay, so join them back up.
  for (let g = 0; g < groups.length - 1; g++) {
    if (groups[g].label === groups[g + 1].label && groups[g].base === groups[g + 1].base) {
      groups[g].to = groups[g + 1].to;
      groups.splice(g + 1, 1);
      g--;
    }
  }

  const parts = groups.map((gr) => {
    const span = gr.from === gr.to ? "Day " + gr.from : "Days " + gr.from + "\u2013" + gr.to;
    return span + " in " + gr.label;
  });
  if (parts.length > 1) parts[parts.length - 1] = "and " + parts[parts.length - 1];
  return parts.join(", ") + ".";
}

/** Everybody who can see this trip, for the access check and for the "who else is on this" line. */
export function tripPeople(T: Trip): { email: string; name?: string }[] {
  return T.pack.people || [];
}

/**
 * A count with its noun: "1 day", "3 days".
 *
 * Written because a brand-new one-day event read "1 days, 0 nights" under its own title, and the same
 * sentence had been hand-written in six places that all got it wrong the same way. English is not going
 * to get easier; there is one of these now.
 */
export function plural(count: number, singular: string, pluralForm?: string): string {
  const n = Math.abs(Number(count) || 0);
  return `${count} ${n === 1 ? singular : (pluralForm ?? `${singular}s`)}`;
}
