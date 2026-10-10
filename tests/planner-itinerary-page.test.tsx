import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The itinerary page, rendered — and held.
//
// The plan is arranged and agreed on The Plan, and the itinerary is what it becomes: published
// only when everybody coming has agreed. These assert the gate from both sides, with the store and
// the session faked exactly as tests/planner-editor-page.test.tsx fakes them.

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

describe("the itinerary, held and printed", () => {
  it("is never held when the event is being arranged FOR other people", async () => {
    // The first question on the way in, and the failure it fixes: an artifact the organiser cannot
    // produce because a guest never opened a link is the app holding the work hostage. Those people
    // never signed up, so their silence may inform — it may not withhold.
    const shown = await render(PLAN, "them");

    expect(shown).not.toContain("Not printed yet");
    expect(shown).toContain("Christmas Eve");
    // What they have said so far is still said, in a line that stays off the printed page.
    expect(shown).toContain("0 of 4 have agreed to this so far");
    expect(shown).toContain("Nobody has to for you to share it");
  });

  it("is not printed while anybody coming has yet to agree", async () => {
    const shown = await render(PLAN);
    expect(shown).toContain("Not printed yet");
    expect(shown).toContain("when everybody coming has agreed");
    expect(shown).toContain("0 of 4 have agreed so far");
    expect(shown).toContain("Go to The Plan");
    // And none of the plan's days are on the page it is withholding.
    expect(shown).not.toContain("Christmas Eve");
  });

  it("prints when everybody has agreed, and carries no form anywhere", async () => {
    const settled = { ...PLAN, agreed: ["p1", "p2", "p3", "p4"] };
    const shown = await render(settled);
    expect(shown).not.toContain("Not printed yet");
    expect(shown).toContain("Christmas Eve");
    expect(shown).toContain("The long walk");
    // The artifact is read-only: no day form, no disclosure to change a day, nothing to type in.
    expect(shown).not.toContain("Change this day");
    expect(shown).not.toContain('name="title"');
    expect(shown).not.toContain('name="itemLabel"');
  });

  it("has always been visible for a plan that names nobody", async () => {
    // A headcount has nobody to ask, so there is no gate to hold it behind.
    const anonymous = { ...PLAN, participants: undefined, party: undefined, rosterModel: undefined };
    const shown = await render(anonymous);
    expect(shown).toContain("Christmas Eve");
  });
});
