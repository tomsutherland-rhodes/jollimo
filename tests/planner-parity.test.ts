import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { computeBudget } from "@/lib/planner/budget";
import { buildRouteStops } from "@/lib/planner/summary";
import { buildTrip } from "@/lib/planner/trip";
import lisbon from "@trips/lisbon-porto/trip";

// The port, measured against the thing it was ported from.
//
// The prototype is frozen and versioned separately, so this is a migration check rather than an
// ongoing guarantee: it runs where that folder still exists, and skips anywhere else (a build
// server, somebody else's machine). Keep it while the reference is around — it is the only thing
// that can say "the new engine and the old engine agree" rather than "the new engine agrees with
// itself", which is what every other test in here can honestly claim.
//
// The engine it drives is the prototype's own: runPage boots its real engine.js and pages.js in a
// DOM harness and injects its real pack file.

/** The prototype's own facade, as much of it as this file reads. Typed, so `old` is not `any`. */
interface PrototypeTrip {
  slug: string;
  name: string;
  friendName: string;
  tagline: string;
  friends: number;
  you: number;
  people: number;
  dayCount: number;
  totalDays: number;
  nights: number;
  year: number;
  rangeShort: string;
  symbol: string;
  currencyName: string;
  target: number;
  flightsPerPerson: number;
  bufferPerDay: number;
  perPerson: number;
  totalGroup: number;
  perPersonPerDay: number;
  underOver: number;
  defaultCat: string;
  days: unknown[];
  categories: unknown;
  copy: { overview: { eyebrow: string; lede: string }; budget: { tableDesc: string } };
  startDate: Date;
  endDate: Date;
  dateForDay(n: number): Date;
  fmt(date: Date, style?: string): string;
  money(amount: number | string | null | undefined): string;
  t(text: string): string;
  dayTotal(day: unknown): number;
}

interface PrototypeHarness {
  runPage(input: { root: string; htmlFile: string; trip: string }): {
    document: { body: unknown };
    errors: unknown[];
    trip: PrototypeTrip;
  };
  serialize(node: unknown): string;
}

/**
 * Where the prototype is.
 *
 * Read from the environment first, because a frozen reference is exactly the sort of thing that gets
 * moved by a filing sweep — and it did: the filing move of 11 October took this folder to 40 Tooling,
 * and the hard-coded path here went on pointing at where it used to be.
 */
const PROTOTYPE =
  process.env.JOLLIMO_PROTOTYPE?.trim() ||
  "C:\\Users\\south\\Documents\\40 Tooling\\4 Websites\\Travel Planner Module";

const HARNESS = path.join(PROTOTYPE, "tools", "_harness.js");
const available = fs.existsSync(HARNESS);

const require = createRequire(import.meta.url);

// THE PROTOTYPE IS BOOTED IN beforeAll, NOT WHILE THE FILE IS COLLECTED.
//
// It used to be four `const`s in the describe body below, and that is a trap: vitest runs a describe's
// body while COLLECTING, even when the suite is skipped — so require() there ran whatever the skip
// guard said, threw when the folder had moved, and failed the file instead of skipping it. A require
// inside beforeAll happens only if the suite is actually going to run.
let harness: PrototypeHarness;
let res: ReturnType<PrototypeHarness["runPage"]>;
let old: PrototypeTrip;
let pageText: string;

describe.skipIf(!available)("the port against the prototype", () => {
  beforeAll(() => {
    harness = require(HARNESS) as PrototypeHarness;
    res = harness.runPage({ root: PROTOTYPE, htmlFile: "budget.html", trip: "lisbon-porto" });
    old = res.trip;
    // The harness is a small DOM, not a browser: it does not implement textContent or the selectors
    // this would reach for. serialize() is how the prototype's own verifier reads a page, so it is
    // how this reads one too.
    pageText = harness.serialize(res.document.body);
  });

  const mine = buildTrip(lisbon);

  it("boots the prototype's own engine on the same pack", () => {
    expect(old, "the prototype produced no trip").toBeTruthy();
    expect(res.errors).toEqual([]);
    expect(old.slug).toBe("lisbon-porto");
  });

  it("agrees on the figure the README advertises", () => {
    // "one example trip: Lisbon & Porto, ten days, four people, €1,653 per person" — an outside
    // source, so this catches a port that is self-consistently wrong.
    expect(old.perPerson).toBe(1653);
    expect(mine.perPerson).toBe(old.perPerson);
  });

  it("agrees on every scalar in the facade", () => {
    for (const key of [
      "slug", "name", "friendName", "tagline",
      "friends", "you", "people",
      "dayCount", "totalDays", "nights", "year",
      "rangeShort", "symbol", "currencyName",
      "target", "flightsPerPerson", "bufferPerDay",
      "perPerson", "totalGroup", "perPersonPerDay", "underOver",
      "defaultCat",
    ] as const) {
      expect(mine[key], key).toEqual(old[key]);
    }
  });

  it("agrees on the dates", () => {
    expect(mine.startDate.toISOString()).toBe(old.startDate.toISOString());
    expect(mine.endDate.toISOString()).toBe(old.endDate.toISOString());
    for (let n = 1; n <= mine.totalDays; n++) {
      expect(mine.dateForDay(n).toISOString(), `day ${n}`).toBe(old.dateForDay(n).toISOString());
      expect(mine.fmt(mine.dateForDay(n), "long"), `day ${n} long`).toBe(old.fmt(old.dateForDay(n), "long"));
      expect(mine.fmt(mine.dateForDay(n), "medium"), `day ${n} medium`).toBe(old.fmt(old.dateForDay(n), "medium"));
    }
  });

  it("agrees on the cost of every single day", () => {
    // One deliberate difference, and it is not a drift. The prototype's dayTotal() sums the items and
    // the room and leaves the daily buffer out, while its own budget page adds the buffer to every
    // day — so the same day cost two different amounts on two pages of the same trip. The port puts
    // the buffer in the day, which means the day figure and the budget page agree. Take it back off
    // and the days match the prototype exactly.
    expect(mine.days.length).toBe(old.days.length);
    mine.days.forEach((day, i) => {
      expect(mine.dayTotal(day) - mine.bufferPerDay, `day ${i + 1} total`).toBe(old.dayTotal(old.days[i]));
    });
  });

  it("agrees on the categories, and on where each one's money comes from", () => {
    expect(mine.categories).toEqual(old.categories);

    const a = computeBudget(mine);
    // The prototype keeps computeBudget inside the page renderer, so its per-category figures are
    // read back off the page it rendered rather than called. Every one of them is on the page: the
    // legend, the split, and the day table's footer.
    for (const col of mine.categories) {
      expect(pageText, `${col.label} ${a.totals[col.id]}`).toContain(mine.money(a.totals[col.id]));
    }
  });

  it("formats money exactly as the prototype did, awkward cases included", () => {
    for (const n of [0, 1, 12, 45.5, 1234, 1653, 12345.67, -50, -0.5, 999.999, 1000000]) {
      expect(mine.money(n), `money(${n})`).toBe(old.money(n));
    }
  });

  it("substitutes the same tokens into the same copy", () => {
    expect(mine.t(mine.copy.overview.eyebrow)).toBe(old.t(old.copy.overview.eyebrow));
    expect(mine.t(mine.copy.overview.lede)).toBe(old.t(old.copy.overview.lede));
    expect(mine.t(mine.copy.budget.tableDesc)).toBe(old.t(old.copy.budget.tableDesc));
    expect(mine.t("an {unknown} token")).toBe(old.t("an {unknown} token"));
  });

  it("renders the same trip: the same number of days on the page, and the same total", () => {
    expect(pageText).toContain(mine.money(mine.perPerson));
    expect(pageText).toContain(`Day ${mine.totalDays}`);
    expect(pageText).toContain(mine.rangeShort);
    // Every day of the trip reached the budget page's day-by-day table.
    for (let n = 1; n <= mine.totalDays; n++) {
      expect(pageText, `day ${n} missing from the rendered page`).toContain(mine.fmt(mine.dateForDay(n), "short"));
    }
  });

  it("draws the same route", () => {
    // The route cards come from a function the prototype kept inside its page renderer, so this
    // compares against the route it actually drew: "Days 1–2 Lisbon", "Day 3 Sintra", and so on.
    const overview = harness.runPage({ root: PROTOTYPE, htmlFile: "index.html", trip: "lisbon-porto" });
    const drawn = harness.serialize(overview.document.body);
    const stops = buildRouteStops(mine);
    expect(stops.length).toBeGreaterThan(1);
    for (const stop of stops) {
      expect(drawn, `${stop.when} ${stop.place}`).toContain(stop.place);
      expect(drawn, `${stop.when} for ${stop.place}`).toContain(stop.when);
    }
  });
});
