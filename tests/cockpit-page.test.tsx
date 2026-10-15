import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Cockpit } from "@/lib/cockpit";

// The cockpit, rendered.
//
// Three tiers, and this checks one of each rather than all of everything: the month (with the event's
// span on the right dates), the day in words, and the two lists that make it a cockpit rather than a
// wall chart. The arithmetic behind them is cockpit.test.ts's job and the reader's is plan-days.test.ts's
// — what a page test can prove that neither can is that the three are actually ON the page, in the
// state the url asked for.

const h = vi.hoisted(() => ({ cockpit: null as unknown }));

vi.mock("@/lib/auth", () => ({
  getSession: async () => ({ account: { id: "acct-1" }, email: "tom@example.com" }),
}));

vi.mock("@/lib/cockpit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cockpit")>("@/lib/cockpit");
  return { ...actual, cockpitFor: async () => h.cockpit };
});

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

const { default: CockpitPage } = await import("@/app/(app)/page");

const EVENT = {
  id: "e1",
  name: "A weekend away",
  module: "travel",
  audience: "us" as const,
  date: "2026-11-27",
  endDate: "2026-11-29",
  days: 3,
  place: "Cape Town",
  headcount: 3,
  currency: "ZAR",
  data: null,
  createdAt: "2026-10-01T00:00:00.000Z",
};

const BLOCK = {
  id: "b-wine",
  label: "Wine tasting",
  time: "14:00",
  part: "afternoon",
  ownerId: null,
  owner: null,
  people: 3,
  waiting: 2,
  eventId: "e1",
  eventName: "A weekend away",
  module: "travel",
  date: "2026-11-28",
  dayIndex: 1,
};

const spanDay = (date: string) => ({ date, events: [EVENT], days: [], blocks: [], unowned: 0, waiting: 0 });

const cockpit = (over: Partial<Cockpit> = {}): Cockpit => ({
  today: "2026-10-15",
  events: [EVENT],
  byDate: new Map([
    ["2026-11-27", spanDay("2026-11-27")],
    [
      "2026-11-28",
      {
        date: "2026-11-28",
        events: [EVENT],
        days: [{ event: EVENT, plan: { index: 1, title: "The long day", city: "Cape Town", blocks: [BLOCK] } }],
        blocks: [BLOCK],
        unowned: 1,
        waiting: 2,
      },
    ],
    ["2026-11-29", spanDay("2026-11-29")],
  ]),
  unowned: [BLOCK],
  unanswered: [BLOCK],
  totals: { events: 1, blocks: 1, unowned: 1, waiting: 2 },
  ...over,
});

/** What a reader sees: React's node separators and entity escapes are markup, not prose. */
const txt = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'");

const render = async (params: Record<string, string> = {}) =>
  txt(renderToStaticMarkup(await CockpitPage({ searchParams: Promise.resolve(params) })));

beforeEach(() => {
  h.cockpit = cockpit();
});

describe("the cockpit", () => {
  it("draws the month that was asked for", async () => {
    const html = await render({ m: "2026-11" });
    expect(html).toContain("Your plans");
    expect(html).toContain("November 2026");
    // The event's own dates, as links to the event.
    expect(html).toContain('href="/e/e1"');
    expect(html).toContain("A weekend away");
  });

  it("opens the day that was asked for, in words", async () => {
    const html = await render({ m: "2026-11", d: "2026-11-28" });
    expect(html).toContain("Saturday, 28 November 2026");
    expect(html).toContain("The long day");
    expect(html).toContain("Cape Town");
    expect(html).toContain("Wine tasting");
    expect(html).toContain("14:00");
  });

  it("says what each block is waiting on, which is the half the grid cannot say", async () => {
    const html = await render({ m: "2026-11", d: "2026-11-28" });
    expect(html).toContain("Nobody looking after it yet");
    expect(html).toContain("2 of 3 not said");
  });

  it("carries both lists, and says how long each one is", async () => {
    const html = await render({ m: "2026-11" });
    expect(html).toContain("Nobody looking after it");
    expect(html).toContain("Nobody has said whether they are in");
    expect(html).toContain("(1)");
    // Each row is a link to the plan the work is done on: this page reads, The Plan writes.
    expect(html).toContain('href="/e/e1/board"');
  });

  it("says a month with nothing in it is a month with nothing in it, and points at the next one", async () => {
    // The commonest thing a person sees here. An empty grid with no explanation reads as a bug.
    const html = await render({ m: "2026-10" });
    expect(html).toContain("Nothing in October 2026");
    expect(html).toContain('href="/?m=2026-11"');
  });

  it("opens on this month when it was not told otherwise", async () => {
    const html = await render({});
    expect(html).toContain("October 2026");
    expect(html).toContain("Nothing on this day");
  });

  it("says nothing ahead when everything is behind", async () => {
    h.cockpit = cockpit({
      byDate: new Map([["2026-01-04", spanDay("2026-01-04")]]),
      events: [{ ...EVENT, date: "2026-01-02", endDate: "2026-01-04" }],
    });
    const html = await render({ m: "2026-01" });
    expect(html).toContain("Nothing ahead");
  });

  it("sends somebody with nothing at all to the question", async () => {
    h.cockpit = cockpit({ events: [], byDate: new Map() });
    await expect(render()).rejects.toThrow("REDIRECT /start");
  });
});
