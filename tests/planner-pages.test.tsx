import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Budget } from "@/components/planner/Budget";
import { Itinerary } from "@/components/planner/Itinerary";
import { NextUp, planIsPriced } from "@/components/planner/NextUp";
import { Overview } from "@/components/planner/Overview";
import { Packing } from "@/components/planner/Packing";
import { EventTabs } from "@/components/planner/EventTabs";
import type { PlannerEvent } from "@/lib/events";
import { TRAVEL } from "@/lib/planner/module";
import { partyPlan } from "@/lib/party/template";
import { computeBudget, groupBudgets } from "@/lib/planner/budget";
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

  it("shows the first few days for a named plan too, because nothing holds the peek back", () => {
    // Lisbon names nobody; this is the same trip with a named roster. The peek is the first few days
    // of the plan as it stands, and a plan in motion is still a plan — there is nothing to pass
    // before reading it.
    const moving = buildTrip({
      ...lisbonPorto,
      you: 1,
      friends: 3,
      rosterModel: "sets-v1",
      participants: [
        { id: "tom", name: "Tom" },
        { id: "sage", name: "Sage" },
        { id: "daniel", name: "Daniel" },
        { id: "nikki", name: "Nikki" },
      ],
      party: { participantIds: ["tom", "sage", "daniel", "nikki"] },
    } as TripPack);
    const peeked = txt(renderToStaticMarkup(<Overview trip={moving} />));

    expect(peeked).toContain(moving.days[0].title);
    expect(peeked).toContain(`See all ${moving.totalDays} days`);
    expect(peeked).not.toContain("still being arranged and agreed");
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
    // The row for the size the plan actually has is marked, in words that do not assume the plan is a
    // trip: it used to read "this trip", which a party and a braai had no answer for.
    expect(html).toContain("as planned");
  });

  it("calls a party a party, because the type knows what it is", () => {
    // THE MONEY PAGE IS THE SAME PAGE FOR EVERY TYPE, so the only thing that can stop a party reading
    // "whole trip" is the type saying its own word. Three places said "trip" without asking.
    const party = buildTrip({
      ...partyPlan({ name: "Forty in the garden", date: "2026-12-31", days: 1, headcount: 8, currency: "ZAR" }),
      slug: "party",
    });
    const partyHtml = txt(renderToStaticMarkup(<Budget trip={party} />));

    expect(partyHtml).toContain("whole party");
    expect(partyHtml).not.toContain("whole trip");
    // The other type words ride the same slot, and travel keeps its own by default.
    expect(buildTrip(lisbonPorto).copy.words.thing).toBe("trip");
  });

  it("hides the group-size table and the verdict when they would be lies", () => {
    const bare = txt(renderToStaticMarkup(<Budget trip={buildTrip(MINIMAL)} />));
    expect(bare).not.toContain("What it costs if the group changes size");
    expect(bare).not.toContain("under target");
    expect(bare).not.toContain("over target");
    expect(bare).not.toContain("heavy");
    expect(bare).not.toContain("Against even");
  });

  it("compares each person against an even split only when the plan asks for it", () => {
    // Lisbon does not ask, so nobody is measured against a split nobody agreed to.
    expect(html).not.toContain("Against even");
    expect(html).not.toContain("if it were even");

    // The same trip, asking: four people, a room on two of them, so the shares differ and the
    // ledger renders — with the comparison beside it.
    const judged = (evenSplit: boolean) =>
      buildTrip({
        ...lisbonPorto,
        you: 1,
        friends: 3,
        rosterModel: "sets-v1",
        participants: [
          { id: "tom", name: "Tom" },
          { id: "sage", name: "Sage" },
          { id: "daniel", name: "Daniel" },
          { id: "nikki", name: "Nikki" },
        ],
        party: { participantIds: ["tom", "sage", "daniel", "nikki"] },
        budget: { ...lisbonPorto.budget, evenSplit },
        days: [
          {
            ...lisbonPorto.days[0],
            items: [{ time: "19:00", label: "Welcome dinner", cost: 40, kind: "food" }],
            lodging: {
              place: lisbonPorto.stays![0].place,
              cost: 200,
              basis: "once",
              participants: { participantIds: ["tom", "sage"] },
            },
          },
        ],
      } as TripPack);

    const asking = txt(renderToStaticMarkup(<Budget trip={judged(true)} />));
    expect(asking).toContain("What each person pays");
    expect(asking).toContain("Against even");
    expect(asking).toContain("if it were even");

    const notAsking = txt(renderToStaticMarkup(<Budget trip={judged(false)} />));
    expect(notAsking).toContain("What each person pays");
    expect(notAsking).not.toContain("Against even");
    expect(notAsking).not.toContain("if it were even");
  });

  it("shows a breakaway budget for a named set of people, and none when no set is named", () => {
    // Lisbon names no groups, so its budget page has no breakaway section to show.
    expect(html).not.toContain("Breakaway budgets");

    // The same trip with two configurations of people: their per-person elements, combined.
    const grouped = buildTrip({
      ...lisbonPorto,
      participants: [
        { id: "tom", name: "Tom" },
        { id: "sage", name: "Sage" },
        { id: "daniel", name: "Daniel" },
        { id: "nikki", name: "Nikki" },
      ],
      party: { participantIds: ["tom", "sage", "daniel", "nikki"] },
      rosterModel: "sets-v1",
      you: 1,
      friends: 3,
      groups: [{ id: "g-pair", name: "From Beijing", participantIds: ["tom", "sage"] }],
    } as TripPack);
    const gb = groupBudgets(grouped, computeBudget(grouped));
    const shown = txt(renderToStaticMarkup(<Budget trip={grouped} />));

    expect(shown).toContain("Breakaway budgets");
    expect(shown).toContain("From Beijing");
    expect(shown).toContain("Between them, the whole trip");
    // The pair's combined figure, and each of their own — never an average pretending to be one.
    for (const group of gb) {
      expect(shown).toContain(grouped.money(group.combined));
      for (const member of group.members) {
        expect(shown).toContain(grouped.money(member.amount));
      }
    }
  });
});

/* ----------------------------------------------------------------- what's next */

describe("what's next, on a plan that has not got going yet", () => {
  const up = (over: { hasPlan?: boolean; named?: boolean; priced?: boolean; shared?: boolean }) =>
    txt(
      renderToStaticMarkup(
        <NextUp
          eventId="e1"
          eventName="A weekend away"
          hasPlan={over.hasPlan ?? false}
          named={over.named ?? true}
          priced={over.priced ?? true}
          shared={over.shared ?? true}
        />,
      ),
    );

  it("says nothing at all once the plan has a thing, a person, a price and somebody else in", () => {
    // It is an orientation for a plan that has not got going, so a plan that has is not told again.
    // This panel used to render for ever, which made every finished event look unfinished.
    expect(up({ hasPlan: true })).toBe("");
    // A plan with blocks but no people, no prices and nobody else still gets it.
    expect(up({ hasPlan: true, named: false, priced: false, shared: false })).toContain("Make your plan");
  });

  it("names the remaining things, each where it is done", () => {
    const shown = up({ hasPlan: false, named: false, priced: false, shared: false });
    expect(shown).toContain("Make your plan");
    expect(shown).toContain("Name the people coming");
    expect(shown).toContain("Add the first thing you will do");
    expect(shown).toContain("Share it with someone");
    expect(shown).toContain("/e/e1/people#who");
    expect(shown).toContain("/e/e1/board");
    expect(shown).toContain("/e/e1/share");
  });

  it("shows only what is left", () => {
    const shown = up({ hasPlan: true, shared: false });
    expect(shown).toContain("Share it with someone");
    expect(shown).toContain("Keep shaping the plan");
  });

  it("says the first step differently once there is something on the plan", () => {
    // The label used to follow `priced`, so a plan full of unpriced activities was told to add the
    // first thing it does. Activity, not money, is what makes a plan started.
    expect(up({ hasPlan: false })).toContain("Add the first thing you will do");
    expect(up({ hasPlan: true, shared: false })).toContain("Keep shaping the plan");
  });

  it("asks for three things at most, and never for an agreement", () => {
    // Everything but sharing is done, so one step is left — and it is about people getting in, not
    // about anybody agreeing to anything. The itinerary is readable whenever, so there is no gate
    // for the banner to chase and no fourth step.
    const shown = up({ shared: false });
    expect(shown).toContain("Share it with someone");
    expect(shown).not.toContain("Get everybody to agree");
    expect(shown.toLowerCase()).not.toContain("agree");
  });

  it("judges a plan priced by anything on it carrying money", () => {
    const bare = { days: [{ items: [{ cost: 0 }] }] };
    expect(planIsPriced(bare)).toBe(false);
    expect(planIsPriced({ budget: { targetPerPerson: 100 }, ...bare })).toBe(true);
    expect(planIsPriced({ budget: { bufferPerDay: 12 }, ...bare })).toBe(true);
    expect(planIsPriced({ days: [{ items: [{ cost: 40 }] }] })).toBe(true);
    expect(planIsPriced({ days: [{ lodging: { cost: 250 } }] })).toBe(true);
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

  it("marks an explicit zero price as free, but omits an unset price", () => {
    expect(html).toContain("is-free");
    expect(html).toContain("free");

    const noPrice = buildTrip({
      ...MINIMAL,
      days: [{ ...MINIMAL.days[0], items: [{ label: "Unpriced", kind: "activity" }] }],
    });
    const noPriceHtml = txt(renderToStaticMarkup(<Itinerary trip={noPrice} />));
    expect(noPriceHtml).toContain("Unpriced");
    expect(noPriceHtml).not.toContain("is-free");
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
    expect(html).toMatch(/to go|Tomorrow|Today|Day \d+ of \d+|It is over/);
  });

  it("says the ticks are not shared, because they are not", () => {
    expect(html).toContain("not shared with anybody else yet");
  });

  it("hides the bookings section for a trip with no bookings", () => {
    const bare = txt(renderToStaticMarkup(<Packing trip={buildTrip(MINIMAL)} />));
    expect(bare).not.toContain("Book it or lose it");
    expect(bare).not.toContain("Check all");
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

  it("has no Days page, because the plan is where a day is written", () => {
    // The editor was folded into the plan — one door to the plan rather than two that overlapped almost
    // totally. The tab went with it, and the old address redirects to the plan (see
    // src/app/(app)/e/[id]/edit/page.tsx).
    expect(raw).not.toContain(`/e/${event.id}/edit`);
    expect(raw).toContain(`/e/${event.id}/share`);
    expect(raw).toContain(">Share</a>");
  });

  it("marks where you are, once", () => {
    expect(raw.match(/aria-current="page"/g)?.length).toBe(1);
  });
});

/* ----------------------------------------------------------- who pays what */

describe("a trip where the lines are not all for everybody", () => {
  // Five people, a room for three of them, and a ticket one person buys for themselves. This is the
  // case the per-person ledger exists for: two people on the trip owe less than the other three, and
  // the page has to say so with figures that add up.
  const scoped = buildTrip({
    slug: "scoped",
    name: "Scoped Trip",
    year: 2026,
    startMonth: 4,
    startDay: 3,
    friends: 4,
    you: 1,
    participants: [
      { id: "p1", name: "Sage" },
      { id: "p2", name: "Tom" },
      { id: "p3", name: "Dev" },
      { id: "p4", name: "Ada" },
      { id: "p5", name: "Sam" },
    ],
    party: { participantIds: ["p1", "p2", "p3", "p4", "p5"] },
    currency: { symbol: "R", code: "ZAR", name: "rand" },
    budget: {
      categories: [
        { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
        { id: "fun", label: "Fun", color: "#654321" },
      ],
    },
    days: [
      {
        city: "Somewhere",
        title: "Day one",
        items: [{ label: "Solo ticket", cost: 80, cat: "fun", participants: { participantIds: ["p5"] } }],
        lodging: {
          place: "House",
          cost: 600,
          basis: "once",
          participants: { participantIds: ["p1", "p2", "p3"] },
        },
      },
    ],
  });

  it("lists what each of them owes, and adds up to the group", () => {
    const shown = txt(PAGES[2].render(scoped));
    expect(shown).toContain("What each person pays");
    // 600 between three is 200 each, and 80 on the one who bought the ticket.
    expect(shown).toContain("R200");
    expect(shown).toContain("R80");
    expect(shown).toContain(scoped.money(scoped.totalGroup));
    // The two who were not in the room owe less than the three who were.
    expect(shown).toContain("Ada");
    expect(shown).toContain("Sam");
  });

  it("shows who is coming, when the plan names somebody", () => {
    const shown = txt(PAGES[0].render(scoped));
    expect(shown).toContain("Who is coming");
    for (const person of scoped.participants) expect(shown, person.name).toContain(person.name);
  });

  it("keeps the headline a per-person figure rather than a group total wearing those words", () => {
    const shown = txt(PAGES[2].render(scoped));
    expect(scoped.perPerson).toBe(Math.round(computeBudget(scoped).total));
    expect(shown).toContain(`${scoped.money(scoped.perPerson)} per person`);
  });

  it("does not print names a pack never wrote down", () => {
    // Lisbon carries a headcount and no roster. Its anonymous slots still divide the money — that is
    // what keeps an old pack costing what it always cost — and printing "Person 2" back at the reader
    // would be the app showing its working rather than their trip.
    expect(txt(PAGES[0].render(lisbon))).not.toContain("Who is coming");
    expect(txt(PAGES[2].render(lisbon))).not.toContain("What each person pays");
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
