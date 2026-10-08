import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Budget } from "@/components/planner/Budget";
import { Itinerary } from "@/components/planner/Itinerary";
import { Links } from "@/components/planner/Links";
import { Overview } from "@/components/planner/Overview";
import { Packing } from "@/components/planner/Packing";
import { EventTabs } from "@/components/planner/EventTabs";
import type { PlannerEvent } from "@/lib/events";
import { TRAVEL } from "@/lib/planner/module";
import { computeBudget } from "@/lib/planner/budget";
import { buildTrip } from "@/lib/planner/trip";
import type { Trip, TripPack } from "@/lib/planner/types";
import { PACKS } from "@trips/index";
import lisbonPorto from "@trips/lisbon-porto/trip";

// The five pages, rendered.
//
// The prototype's verify.js rendered each page in a DOM harness and checked the mounts were filled.
// These render the same pages to static markup with react-dom/server and check what matters to a
// reader: the numbers agree between pages, nothing prints NaN, no {token} was left unresolved, and
// a page whose trip has no data for a section does not render that section's heading.
//
// The pack is the same Lisbon & Porto the prototype verified, so a failure here is comparable with
// tests/planner-parity.test.ts, which checks these same figures against the prototype's own engine.

/**
 * What a reader actually sees: entity-decoded, and with React's node separators removed.
 *
 * "Food & drink" is in the markup as "Food &amp; drink", and React writes <!-- --> between two
 * adjacent text nodes, so a path rendered as three expressions arrives with a comment in the
 * middle of it. Both are markup details, not things a reader meets.
 */
const txt = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'");

const PAGES: { name: string; render: (trip: Trip) => string }[] = [
  { name: "overview", render: (t) => renderToStaticMarkup(<Overview trip={t} />) },
  { name: "itinerary", render: (t) => renderToStaticMarkup(<Itinerary trip={t} />) },
  { name: "budget", render: (t) => renderToStaticMarkup(<Budget trip={t} />) },
  { name: "packing", render: (t) => renderToStaticMarkup(<Packing trip={t} />) },
  { name: "links", render: (t) => renderToStaticMarkup(<Links trip={t} />) },
];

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

const lisbon = buildTrip(lisbonPorto);
const lisbonHtml = txt(renderToStaticMarkup(<Overview trip={lisbon} />));

/* ------------------------------------------------------- every page, every pack */

describe.each(PACKS.map((p) => [p.slug, buildTrip(p)] as const))("every page of %s", (_slug, trip) => {
  it.each(PAGES.map((p) => [p.name, p] as const))("%s renders", (_name, page) => {
    expect(() => page.render(trip as Trip)).not.toThrow();
  });

  it.each(PAGES.map((p) => [p.name, p] as const))("%s prints no NaN, undefined or Infinity", (_name, page) => {
    expect(page.render(trip as Trip)).not.toMatch(/NaN|undefined|Infinity/);
  });

  it.each(PAGES.map((p) => [p.name, p] as const))("%s leaves no {token} unresolved", (_name, page) => {
    const unresolved = txt(page.render(trip as Trip)).match(/\{[a-zA-Z][a-zA-Z0-9]*\}/g);
    expect(unresolved ?? []).toEqual([]);
  });
});

/* -------------------------------------------------------------------- overview */

describe("the overview", () => {
  const html = lisbonHtml;

  it("leads with the figures the whole trip is judged on", () => {
    expect(html).toContain(lisbon.money(lisbon.perPerson));
    expect(html).toContain(lisbon.money(lisbon.totalGroup));
    expect(html).toContain(lisbon.rangeShort);
    expect(html).toContain("Per person");
    expect(html).toContain("Group total");
  });

  it("collapses consecutive days in one place into a single stop", () => {
    // A stop is a run of days spent in the same place, NOT a run of nights in the same bed. So a
    // day trip out of Lisbon is its own stop, and the route reads as eight cards for a trip whose
    // tagline says "three bases". The prototype drew it the same way — see tests/planner-parity,
    // which checks these stops against the prototype's own rendered route — and changing it is a
    // decision rather than a port, so it is reported rather than quietly fixed.
    expect(html).toContain("Days 1–2");
    expect(html).toContain("Days 8–9");
    for (const place of ["Lisbon", "Sintra", "Douro Valley", "Porto"]) {
      expect(html, place).toContain(place);
    }
  });

  it("shows the first few days and links to the rest", () => {
    expect(html).toContain(lisbon.days[0].title);
    expect(html).toContain(`See all ${lisbon.totalDays} days`);
    // An event's pages hang off the event's id, which packFor() puts in the trip's slug.
    expect(html).toContain(`/e/${lisbon.slug}/itinerary`);
  });

  it("gives a target card only when the pack sets a target", () => {
    expect(html).toContain("Budget target");
    expect(txt(renderToStaticMarkup(<Overview trip={buildTrip(MINIMAL)} />))).not.toContain("Budget target");
  });
});

/* ---------------------------------------------------------------------- budget */

describe("the budget", () => {
  const html = txt(renderToStaticMarkup(<Budget trip={lisbon} />));
  const b = computeBudget(lisbon);

  it("states the same per-person figure as the overview", () => {
    expect(html).toContain(`${lisbon.money(lisbon.perPerson)} per person`);
    expect(lisbonHtml).toContain(lisbon.money(lisbon.perPerson));
  });

  it("shows every category, and its money, in the legend", () => {
    for (const row of b.rows) {
      expect(html, row.label).toContain(row.label);
      expect(html, `${row.label} amount`).toContain(lisbon.money(row.amount));
    }
  });

  it("totals the day table to the per-person figure plus the flights", () => {
    // The footer's last cell is everything on the ground; flights sit outside the daily table.
    const flights = b.flightsCat ? b.totals[b.flightsCat.id] : 0;
    expect(html).toContain(lisbon.money(b.total - flights));
    expect(lisbon.money(b.total)).toBe(lisbon.money(lisbon.perPerson));
  });

  it("has a row for every day", () => {
    for (let n = 1; n <= lisbon.totalDays; n++) {
      expect(html, `day ${n}`).toContain(`Day ${n}`);
    }
  });

  it("offers the group-size table, because rooms are modelled", () => {
    expect(html).toContain("What it costs if the group changes size");
    expect(html).toContain("this trip");
  });

  it("hides the group-size table and the verdict when they would be lies", () => {
    const bare = txt(renderToStaticMarkup(<Budget trip={buildTrip(MINIMAL)} />));
    expect(bare).not.toContain("What it costs if the group changes size");
    expect(bare).not.toContain("under target");
    expect(bare).not.toContain("over target");
    expect(bare).not.toContain("heavy");
  });
});

/* ------------------------------------------------------------------- itinerary */

describe("the itinerary", () => {
  const raw = renderToStaticMarkup(<Itinerary trip={lisbon} />);
  const html = txt(raw);

  it("has a card for every day, in order", () => {
    for (const day of lisbon.days) expect(html, day.title).toContain(day.title);
    expect(raw.match(/class="pl-day"/g)?.length).toBe(lisbon.totalDays);
  });

  it("bands the cities as the trip moves between them", () => {
    expect(raw.match(/class="pl-city-band"/g)?.length).toBeGreaterThan(1);
    expect(html).toContain("Sintra");
  });

  it("marks a free stop as free rather than as a price of nothing", () => {
    expect(html).toContain("is-free");
    expect(html).toContain("free");
  });

  it("totals each day and offers the print controls", () => {
    expect(html).toContain("Day total:");
    expect(html).toContain("Print / save as PDF");
  });
});

/* --------------------------------------------------------------------- packing */

describe("packing", () => {
  const html = txt(renderToStaticMarkup(<Packing trip={lisbon} />));

  it("renders the bookings table and the packing list", () => {
    expect(html).toContain("Book it or lose it");
    expect(html).toContain("Packing");
    expect(html).toContain("Check all");
  });

  it("renders every packing item", () => {
    for (const cat of lisbon.pack.packing ?? []) {
      expect(html, cat.category).toContain(cat.category);
      for (const item of cat.items) expect(html, item.text).toContain(item.text);
    }
  });

  it("renders a countdown", () => {
    expect(html).toMatch(/to go|Tomorrow|Today|You are on the trip|Trip finished/);
  });

  it("says the ticks are not shared, because they are not", () => {
    expect(html).toContain("not shared with anybody else on the trip yet");
  });

  it("hides the bookings section for a trip with no bookings", () => {
    const bare = txt(renderToStaticMarkup(<Packing trip={buildTrip(MINIMAL)} />));
    expect(bare).not.toContain("Book it or lose it");
    expect(bare).not.toContain("Check all");
  });
});

/* ----------------------------------------------------------------------- links */

describe("bookings & links", () => {
  const html = txt(renderToStaticMarkup(<Links trip={lisbon} />));

  it("lists where you sleep", () => {
    for (const stay of lisbon.pack.stays ?? []) {
      expect(html, stay.place).toContain(stay.place);
    }
  });

  it("shows the emergency contacts, and says where they come from", () => {
    expect(html).toContain("If something goes wrong");
    expect(html).toContain("112");
    expect(html).toContain("trips/lisbon-porto/trip.ts");
  });

  it("marks a link with no address instead of rendering a dead one", () => {
    const withEmpty: TripPack = {
      ...MINIMAL,
      links: [{ label: "Transport", blurb: "One line.", items: [{ title: "CP", url: "", note: "Why it matters." }] }],
    };
    const bare = txt(renderToStaticMarkup(<Links trip={buildTrip(withEmpty)} />));
    expect(bare).toContain("no link yet");
    expect(bare).not.toContain('href=""');
  });

  it("hides the stays table when there are no stays", () => {
    const bare = txt(renderToStaticMarkup(<Links trip={buildTrip(MINIMAL)} />));
    expect(bare).not.toContain("Where you are sleeping");
  });
});

/* ------------------------------------------------------------------------- nav */

describe("the event tabs", () => {
  const event: PlannerEvent = {
    id: "abc-123",
    name: "Kyoto in spring",
    module: "travel",
    date: "2026-04-02",
    endDate: "2026-04-04",
    days: 3,
    place: "",
    headcount: 4,
    currency: "ZAR",
    data: null,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const raw = renderToStaticMarkup(<EventTabs event={event} mod={TRAVEL} current="budget" />);

  it("links every page the module declares, with the event in the path", () => {
    for (const page of TRAVEL.pages) {
      const href = page.segment ? `/e/${event.id}/${page.segment}` : `/e/${event.id}`;
      expect(raw, href).toContain(`href="${href}"`);
    }
  });

  it("includes the editor, because the module declares it as a page", () => {
    expect(raw).toContain(`/e/${event.id}/edit`);
  });

  it("marks where you are, once", () => {
    expect(raw.match(/aria-current="page"/g)?.length).toBe(1);
  });
});

/* ------------------------------------------------------------- the pack boundary */

describe("the pack boundary", () => {
  // What is in a pack is somebody's phone number and where they sleep on a given night. Those
  // objects must never be pulled into a browser bundle, and the way that happens by accident is a
  // client component importing the registry. So: no client component may.
  const src = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..", "src");

  function clientFiles(dir: string, found: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) clientFiles(full, found);
      else if (/\.tsx?$/.test(entry.name)) {
        const source = fs.readFileSync(full, "utf8");
        if (/^\s*["']use client["']/m.test(source)) found.push(full);
      }
    }
    return found;
  }

  it("finds the client components it is meant to be checking", () => {
    expect(clientFiles(src).length).toBeGreaterThan(0);
  });

  it("no client component imports a pack, or the registry that holds them", () => {
    const offenders = clientFiles(src).filter((file) => {
      const source = fs.readFileSync(file, "utf8");
      return /from\s+["']@trips|lib\/planner\/registry/.test(source);
    });
    expect(offenders.map((f) => path.relative(src, f))).toEqual([]);
  });
});
