import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The itinerary page, rendered.
//
// the plan is arranged on the plan, and the itinerary is that plan said in order. It used to be held
// until everybody coming had agreed to it; it is readable whenever now, so what is left to assert is
// the two things that are still true of it — the days are on the page, and there is nothing on it to
// type in. The store and the session are faked exactly as tests/planner-editor-page.test.tsx fakes
// them.

const h = vi.hoisted(() => ({ event: null as Record<string, unknown> | null }));

vi.mock("@/lib/auth", () => ({
  getSession: async () => ({ account: { id: "acct-1" }, email: "tom@example.com", userId: "acct-1" }),
}));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    findOne: async () => h.event,
    list: async () => (h.event ? [h.event] : []),
    update: async (_table: string, _id: string, patch: Record<string, unknown>) => patch,
    insert: async (_table: string, row: unknown) => row,
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT FOUND");
  },
}));

const { default: ItineraryPage } = await import("@/app/(app)/e/[id]/itinerary/page");

/** What a reader sees: React's node separators and entity escapes are markup, not prose. */
const txt = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'");

const PLAN = {
  slug: "e1",
  name: "Christmas in Shanghai",
  year: 2026,
  startMonth: 12,
  startDay: 24,
  friends: 3,
  you: 1,
  rosterModel: "sets-v1",
  participants: [
    { id: "p1", name: "Sage" },
    { id: "p2", name: "Tom" },
    { id: "p3", name: "Dev" },
    { id: "p4", name: "Ada" },
  ],
  party: { participantIds: ["p1", "p2", "p3", "p4"] },
  currency: { code: "ZAR", symbol: "R", name: "rand" },
  budget: {
    categories: [
      { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
      { id: "fun", label: "Fun", color: "#654321" },
    ],
  },
  days: [
    {
      city: "Shanghai",
      title: "Christmas Eve",
      items: [{ id: "b1", label: "The long walk", time: "09:30", slot: "morning", cost: 0, kind: "activity" }],
    },
    {
      city: "Shanghai",
      title: "Christmas Day",
      items: [{ id: "b2", label: "Market", cost: 120, kind: "activity" }],
    },
  ],
};

async function render(data: unknown, audience = "us"): Promise<string> {
  h.event = {
    id: "e1",
    accountId: "acct-1",
    name: "Christmas in Shanghai",
    module: "travel",
    type: "travel",
    audience,
    date: "2026-12-24",
    endDate: "2026-12-25",
    days: 2,
    place: "Shanghai",
    headcount: 4,
    currency: "ZAR",
    data,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const ui = await ItineraryPage({
    params: Promise.resolve({ id: "e1" }),
  });
  return txt(renderToStaticMarkup(ui));
}

describe("the itinerary, readable whenever", () => {
  it("renders the plan for a named roster, with nobody's agreement to collect first", async () => {
    const shown = await render(PLAN);

    expect(shown).toContain("Christmas Eve");
    expect(shown).toContain("The long walk");
    expect(shown).not.toContain("Not printed yet");
  });

  it("lists a day by part of it, then by the clock, then in entry order", async () => {
    const day = {
      ...PLAN.days[0],
      items: [
        { id: "evening-untimed", label: "Evening note", slot: "evening", kind: "food" },
        { id: "afternoon-untimed", label: "Afternoon note", slot: "afternoon", kind: "rest" },
        { id: "late", label: "Dinner", time: "19:00", slot: "evening", kind: "food" },
        { id: "early", label: "Breakfast", time: "08:00", slot: "morning", kind: "food" },
        { id: "morning-untimed", label: "Morning note", slot: "morning", kind: "rest" },
        { id: "anytime", label: "Flexible stop", kind: "activity" },
      ],
    };
    const shown = await render({ ...PLAN, days: [day, PLAN.days[1]] });
    const dayOne = shown.slice(shown.indexOf('id="day-1"'), shown.indexOf('id="day-2"'));

    // The order somebody reads a day in: the untimed anything first, then morning (its 08:00 before its
    // note), afternoon, evening. Sorting the clock times to the top instead put the 19:00 dinner above
    // the morning note, which is a list of two appointments followed by a note that lost its place.
    const orderedLabels = ["Flexible stop", "Breakfast", "Morning note", "Afternoon note", "Dinner", "Evening note"];
    const positions = orderedLabels.map((label) => dayOne.indexOf(label));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("reads the same whether the event is ours or arranged for other people", async () => {
    // The audience decides whose money the figures are and who can get in. It does not decide whether
    // the plan can be read — nothing gates the itinerary for either of them any more.
    const theirs = await render(PLAN, "them");

    expect(theirs).toContain("Christmas Eve");
    expect(theirs).not.toContain("Not printed yet");
  });

  it("carries no form anywhere, whichever way it was reached", async () => {
    const shown = await render(PLAN);
    // The artifact is read-only: no day form, no disclosure to change a day, nothing to type in.
    expect(shown).not.toContain("Change this day");
    expect(shown).not.toContain('name="title"');
    expect(shown).not.toContain('name="itemLabel"');
  });

  it("renders for a plan that names nobody, which has nobody to ask", async () => {
    const anonymous = { ...PLAN, participants: undefined, party: undefined, rosterModel: undefined };
    const shown = await render(anonymous);
    expect(shown).toContain("Christmas Eve");
  });
});
