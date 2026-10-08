import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { PACKS } from "@trips/index";
import { checkAccess, canSee } from "@/lib/planner/access";
import { computeBudget, scalingRows, tableColumns, groundTotal } from "@/lib/planner/budget";
import { buildRouteStops, tripSummary } from "@/lib/planner/summary";
import { buildTrip } from "@/lib/planner/trip";
import type { TripPack } from "@/lib/planner/types";
import { errorsOnly, validatePack } from "@/lib/planner/validate";

// The pack contract, and the promise that a thin pack still produces a whole trip.
//
// A port of the prototype's tools/verify-trips.js. Twenty-six of its checks were about markup, and
// those live in tests/planner-pages.test.tsx now, where there is markup to check. What is here is
// everything true of the data: the contract itself, the arithmetic, and the three packs that prove
// the engine degrades instead of inventing a number.

/* ------------------------------------------------------------------ fixtures */

/** Required fields only. Renders a complete site, or it is not degrading. */
const MINIMAL: TripPack = {
  slug: "minimal",
  name: "Minimal Trip",
  year: 2031,
  startMonth: 3,
  startDay: 7,
  friends: 1,
  you: 1,
  currency: { symbol: "#", code: "XXX", name: "units" },
  days: [
    { city: "Place A", title: "Arrive", items: [{ time: "09:00", label: "Land", cost: 0, kind: "transport" }] },
    { city: "Place B", title: "Move on", items: [{ time: "10:00", label: "Go", cost: 0, kind: "activity" }] },
  ],
};

/** Everything costs nothing. The classic way to render "NaN" onto a page. */
const ZERO_COST: TripPack = {
  slug: "zero",
  name: "A Free Weekend",
  year: 2032,
  startMonth: 6,
  startDay: 1,
  friends: 2,
  you: 1,
  currency: { symbol: "£", code: "GBP", name: "pounds" },
  budget: { targetPerPerson: 0, flightsPerPerson: 0, bufferPerDay: 0 },
  days: [
    { city: "Home", title: "Nothing much", items: [{ time: "10:00", label: "Walk", cost: 0, kind: "activity" }] },
    { city: "Home", title: "Still nothing", items: [{ time: "10:00", label: "Sleep", cost: 0, kind: "rest" }] },
  ],
};

/** One day. No nights, and every divide-by-days has a chance to be a divide-by-zero. */
const ONE_DAY: TripPack = {
  slug: "one-day",
  name: "A Day Out",
  year: 2033,
  startMonth: 9,
  startDay: 12,
  friends: 3,
  you: 1,
  currency: { symbol: "$", code: "USD", name: "dollars" },
  budget: { flightsPerPerson: 0, bufferPerDay: 10 },
  days: [{ city: "There", title: "The only day", items: [{ time: "09:00", label: "Go", cost: 25, kind: "activity" }] }],
};

/* ------------------------------------------------------------------- helpers */

/** Every string the renderers will put on a page for this trip. */
function everyFigure(T: ReturnType<typeof buildTrip>): string[] {
  const b = computeBudget(T);
  return [
    T.money(T.perPerson),
    T.money(T.totalGroup),
    T.money(T.perPersonPerDay),
    T.money(T.underOver),
    T.money(b.total),
    T.money(b.groupTotal),
    T.money(b.diff),
    T.money(groundTotal(b)),
    ...b.rows.map((r) => T.money(r.amount) + " " + r.pct.toFixed(1) + "%"),
    ...b.perDay.map((d) => T.money(d.total)),
    ...scalingRows(T, b).map((r) => T.money(Math.round(r.perPerson)) + " " + T.money(r.groupTotal)),
    ...T.days.map((d) => T.money(T.dayTotal(d))),
    T.rangeShort,
    tripSummary(T),
    ...buildRouteStops(T).map((s) => `${s.when} ${s.detail}`),
    T.copy.overview.eyebrow,
    T.copy.overview.lede,
    T.t(T.copy.budget.tableDesc),
    T.t(T.copy.budget.perCategoryDesc),
  ];
}

function expectNoLies(strings: string[]) {
  for (const s of strings) {
    expect(s, `"${s}" reached a page`).not.toMatch(/NaN|undefined|Infinity/);
  }
}

/* --------------------------------------------------------- the shipped packs */

describe("the registry", () => {
  it("has at least one trip", () => {
    expect(PACKS.length).toBeGreaterThan(0);
  });

  it("gives every trip a unique, url-safe slug", () => {
    const slugs = PACKS.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9][a-z0-9-]*$/);
  });
});

/* ----------------------------------------------------------------- the folder */

// A pack lives at trips/<slug>/trip.ts, and the registry is what makes it reachable. Nothing links
// those three facts at runtime — the import path is written by hand — so this walks the folder and
// checks the agreement. Without it, a trip in a folder called `kyoto` that calls itself `my-trip`
// is served at /planner/my-trip and looks fine until somebody goes looking for the file.
//
// This is also what feeds the folder name into the contract's own slug check. The check has always
// existed in validatePack; until now nothing passed it a folder to compare against.

const TRIPS_DIR = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..", "trips");

function tripFolders(): string[] {
  return fs
    .readdirSync(TRIPS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("_"))
    .map((e) => e.name)
    .sort();
}

async function loadPack(folder: string): Promise<TripPack> {
  const mod = await import(pathToFileURL(path.join(TRIPS_DIR, folder, "trip.ts")).href);
  return mod.default as TripPack;
}

describe("the trips folder", () => {
  it("has a trip.ts in every trip folder", () => {
    const missing = tripFolders().filter((f) => !fs.existsSync(path.join(TRIPS_DIR, f, "trip.ts")));
    expect(missing).toEqual([]);
  });

  it("has every folder registered, and every registered pack in a folder", () => {
    const folders = tripFolders();
    expect(folders.length).toBeGreaterThan(0);
    // The registry is derived from the imports, so a folder nobody imported is a trip that exists
    // on disk and nowhere else — which is exactly the mistake worth catching.
    expect([...folders].sort()).toEqual([...PACKS.map((p) => p.slug)].sort());
  });

  it("has the folder name, the slug and the registry agreeing", async () => {
    for (const folder of tripFolders()) {
      const pack = await loadPack(folder);
      const problems = errorsOnly(validatePack(pack, { slug: folder }));
      expect(problems.map((p) => `${p.where}: ${p.message}`).join("\n"), folder).toBe("");
    }
  });

  it("does not register the template", () => {
    expect(PACKS.some((p) => p.slug === "my-trip" || p.slug === "_template")).toBe(false);
  });
});

describe.each(PACKS.map((p) => [p.slug, p] as const))("contract: %s", (slug, pack) => {
  it("passes every pack rule with no errors", () => {
    // The folder-vs-slug half of this check needs a folder, and this has only the pack, so it is
    // checked in "the trips folder" below — which passes the folder name in and would catch a
    // mismatch. Everything else is checked here.
    const problems = errorsOnly(validatePack(pack));
    expect(problems.map((p) => `${p.where}: ${p.message}`).join("\n")).toBe("");
  });

  it("builds a trip whose length comes from its days", () => {
    const T = buildTrip(pack);
    expect(T.allDays.length).toBe(pack.days.length);
    expect(T.totalDays).toBe(pack.dayCount ?? pack.days.length);
    expect(T.nights).toBe(T.totalDays - 1);
    expect(T.people).toBe(T.friends + T.you);
  });

  it("starts on the day the pack says and ends the right distance later", () => {
    const T = buildTrip(pack);
    expect(T.startDate.getUTCMonth()).toBe(pack.startMonth - 1);
    expect(T.startDate.getUTCDate()).toBe(pack.startDay);
    const last = T.dateForDay(T.totalDays);
    expect(last.getTime() - T.startDate.getTime()).toBe((T.totalDays - 1) * 86400000);
  });

  it("adds the per-person total up the same way twice", () => {
    const T = buildTrip(pack);
    // The daily buffer is inside dayTotal() rather than added on top of it: the itinerary's day
    // figure and the budget page's day figure are the same number, and this test used to add the
    // buffer a second time to compensate for the one place that left it out.
    const fromDays = T.days.reduce((sum, d) => sum + T.dayTotal(d), 0);
    const expected = Math.round(T.flightsPerPerson + fromDays);
    expect(T.perPerson).toBe(expected);
    expect(T.totalGroup).toBe(Math.round(T.perPerson * T.people));
  });

  it("puts every category's money where the category says it comes from", () => {
    const T = buildTrip(pack);
    const b = computeBudget(T);
    const lodging = T.days.reduce((s, d) => s + (d.lodging?.cost ? Number(d.lodging.cost) : 0), 0);
    if (b.lodgingCat) expect(b.totals[b.lodgingCat.id]).toBe(lodging);
    if (b.bufferCat) expect(b.totals[b.bufferCat.id]).toBe(T.bufferPerDay * T.totalDays);
    if (b.flightsCat) expect(b.totals[b.flightsCat.id]).toBe(T.flightsPerPerson);
  });

  it("has a budget total that is the sum of its own rows, and matches the facade", () => {
    const T = buildTrip(pack);
    const b = computeBudget(T);
    const sum = b.rows.reduce((s, r) => s + r.amount, 0);
    expect(Math.round(sum)).toBe(Math.round(b.total));
    expect(Math.round(b.total)).toBe(T.perPerson);
  });

  it("has a day table whose columns add up to its footer", () => {
    const T = buildTrip(pack);
    const b = computeBudget(T);
    for (const col of tableColumns(T)) {
      const perDay = b.perDay.reduce((s, d) => s + (d.bycat[col.id] || 0), 0);
      // The footer is the whole trip, so per-day plus the one-off flights.
      const footer = b.totals[col.id];
      expect(footer).toBeCloseTo(perDay + (col.source === "flights" ? T.flightsPerPerson : 0), 6);
    }
  });

  it("never prints NaN, undefined or Infinity", () => {
    expectNoLies(everyFigure(buildTrip(pack)));
  });
});

/* ---------------------------------------------------------------- degradation */

describe("a pack with only the required fields", () => {
  const T = buildTrip(MINIMAL);

  it("builds a whole trip", () => {
    expect(T.totalDays).toBe(2);
    expect(T.name).toBe("Minimal Trip");
  });

  it("still prints a per-person figure and a group total", () => {
    expect(T.money(T.perPerson)).toBe("#0");
    expect(T.money(T.totalGroup)).toBe("#0");
  });

  it("hides the group-size table, because no rooms are modelled", () => {
    // It would otherwise claim savings that do not exist.
    expect(scalingRows(T, computeBudget(T))).toEqual([]);
  });

  it("hides the target verdict, because there is no target", () => {
    expect(T.target).toBe(0);
    expect(T.underOver).toBe(0);
  });

  it("has no packing, bookings, stays or links to render", () => {
    expect(T.pack.packing ?? []).toEqual([]);
    expect(T.pack.bookings ?? []).toEqual([]);
    expect(T.pack.stays ?? []).toEqual([]);
    expect(T.pack.links ?? []).toEqual([]);
  });

  it("still describes its own route", () => {
    expect(tripSummary(T)).toBe("Day 1 in Place A, and Day 2 in Place B.");
    expect(buildRouteStops(T).map((s) => s.place)).toEqual(["Place A", "Place B"]);
  });

  it("never prints NaN, undefined or Infinity", () => {
    expectNoLies(everyFigure(T));
  });
});

describe("a pack whose costs are all zero", () => {
  const T = buildTrip(ZERO_COST);
  const b = computeBudget(T);

  it("reports the total as zero rather than as a blank", () => {
    expect(b.total).toBe(0);
    expect(T.perPerson).toBe(0);
    expect(T.money(0)).toBe("£0");
  });

  it("does not divide by zero anywhere", () => {
    expect(Number.isFinite(T.perPersonPerDay)).toBe(true);
    // Every category share of a zero total is 0%, not NaN.
    for (const r of b.rows) expect(r.pct).toBe(0);
  });

  it("never prints NaN, undefined or Infinity", () => {
    expectNoLies(everyFigure(T));
  });
});

describe("a one-day trip", () => {
  const T = buildTrip(ONE_DAY);
  const b = computeBudget(T);

  it("has no nights", () => {
    expect(T.totalDays).toBe(1);
    expect(T.nights).toBe(0);
  });

  it("costs the item plus the buffer, per person", () => {
    expect(T.perPerson).toBe(35);
    expect(b.total).toBe(35);
  });

  it("scales to the group", () => {
    expect(T.people).toBe(4);
    expect(T.totalGroup).toBe(140);
  });

  it("never prints NaN, undefined or Infinity", () => {
    expectNoLies(everyFigure(T));
  });
});

/* --------------------------------------------------------------------- access */

describe("who can see a trip", () => {
  const shared: TripPack = { ...MINIMAL, people: [{ email: "Tom@Example.com", name: "Tom" }, { email: "mara@example.com" }] };

  it("lets in an address the pack names, whatever its case or spacing", () => {
    expect(canSee(shared, "tom@example.com")).toBe(true);
    expect(canSee(shared, "  TOM@EXAMPLE.COM ")).toBe(true);
  });

  it("keeps out an address it does not name", () => {
    expect(canSee(shared, "stranger@example.com")).toBe(false);
    expect(checkAccess(shared, "stranger@example.com")).toEqual({ ok: false, reason: "not-listed" });
  });

  it("keeps out somebody who is not signed in", () => {
    expect(checkAccess(shared, null)).toEqual({ ok: false, reason: "not-signed-in" });
    expect(checkAccess(shared, "")).toEqual({ ok: false, reason: "not-signed-in" });
  });

  it("fails closed for a pack that names nobody", () => {
    expect(checkAccess(MINIMAL, "tom@example.com")).toEqual({ ok: false, reason: "nobody-named" });
    expect(canSee(MINIMAL, "tom@example.com")).toBe(false);
  });
});
