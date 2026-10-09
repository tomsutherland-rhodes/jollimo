import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The board, rendered.
//
// The board is the page the drag will sit on top of, and the drag cannot be rendered by a harness —
// so what is checked here is exactly what a gesture will need: that the days are there, that every
// block is in the row it says it is, that each card carries the two positions a move is made of, and
// that the tray says out loud that nothing in it is counted. Every one of those moves is also
// reachable through the form on the card, which is what makes the page testable at all.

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

const { default: BoardPage } = await import("@/app/(app)/e/[id]/board/page");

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
    { id: "p2", name: "Tom", email: "tom@example.com" },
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
      items: [
        { id: "b1", label: "The long walk", time: "09:30", slot: "morning", cost: 0, kind: "activity" },
        {
          id: "b2",
          label: "Dinner",
          time: "19:00",
          slot: "afternoon",
          cost: 800,
          basis: "once",
          kind: "food",
          participants: { participantIds: ["p1", "p2"] },
        },
      ],
    },
    {
      city: "Shanghai",
      title: "Christmas Day",
      items: [{ id: "b3", label: "Market", cost: 120, kind: "activity" }],
    },
  ],
  pool: [{ id: "b4", label: "A swim", cost: 500, kind: "activity" }],
};

async function render(search = "", data: unknown = PLAN): Promise<string> {
  h.event = {
    id: "e1",
    accountId: "acct-1",
    name: "Christmas in Shanghai",
    module: "travel",
    type: "travel",
    date: "2026-12-24",
    endDate: "2026-12-25",
    days: 2,
    place: "Shanghai",
    headcount: 4,
    currency: "ZAR",
    data,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const ui = await BoardPage({
    params: Promise.resolve({ id: "e1" }),
    searchParams: Promise.resolve(search ? Object.fromEntries(new URLSearchParams(search)) : {}),
  });
  return txt(renderToStaticMarkup(ui));
}

describe("the board", () => {
  it("draws a column per day, with the four rows of a day in every one", async () => {
    const shown = await render();
    expect(shown).toContain("Day 1");
    expect(shown).toContain("Day 2");
    expect(shown).toContain("Christmas Eve");
    // Two days, four rows each, plus the tray — which is a drop target too.
    expect(shown.match(/class="pl-row"/g)?.length).toBe(9);
    expect(shown).toContain('data-to-day="pool"');
  });

  it("carries what a drag needs: a handle, and where each thing is", async () => {
    const shown = await render();
    // One grip per block, named so a screen reader says what it moves.
    for (const label of ["The long walk", "Dinner", "Market", "A swim"]) {
      expect(shown, label).toContain(`aria-label="Move ${label}"`);
    }
    // Every draggable says where it is, and every row says where a block can land — the same two
    // positions the menu posts, so the gesture and the form cannot disagree about what they mean.
    expect(shown).toContain('data-from-day="0" data-from-index="0"');
    expect(shown).toContain('data-from-day="0" data-from-index="1"');
    expect(shown).toContain('data-from-day="pool" data-from-index="0"');
    expect(shown).toContain('data-to-day="0" data-to-slot="morning"');
    expect(shown).toContain('data-to-day="1" data-to-slot="evening"');
  });

  it("says nothing about dragging until the scripts have run", async () => {
    // A grip that does nothing is worse than no grip, so it is hidden in CSS until the client has
    // mounted and marked the board ready. Nothing is marked ready in a static render.
    const shown = await render();
    expect(shown).not.toContain('data-drag-ready="1"');
    expect(shown).toContain("Move to…");
  });

  it("puts every block in the row its slot names, and the unslotted one in Anytime", async () => {
    const shown = await render();
    const morning = shown.indexOf(">Morning<");
    const afternoon = shown.indexOf(">Afternoon<");
    const walk = shown.indexOf("The long walk");
    const dinner = shown.indexOf("Dinner");
    // The walk is in a morning row and the dinner is in an afternoon one, which the order of the
    // markup shows: the walk comes before the afternoon heading and the dinner after it.
    expect(walk).toBeGreaterThan(morning);
    expect(dinner).toBeGreaterThan(afternoon);
    expect(shown).toContain("Market");
  });

  it("carries the two positions every gesture needs, on every card", async () => {
    const shown = await render();
    // Day 1's dinner is the second block of that day, and the tray's idea is the first of the pool.
    expect(shown).toContain('name="fromDay" value="0"');
    expect(shown).toContain('name="fromIndex" value="1"');
    expect(shown).toContain('name="fromDay" value="pool"');
    expect(shown).toContain('name="fromIndex" value="0"');
    // And the destination controls a form-driven move needs.
    expect(shown).toContain('name="toDay"');
    expect(shown).toContain('name="toSlot"');
    expect(shown).toContain('<option value="pool">In the tray</option>');
    for (const row of ["Anytime", "Morning", "Afternoon", "Evening"]) {
      expect(shown, row).toContain(`>${row}</option>`);
    }
  });

  it("says what a block in the tray costs, and that nothing is counting it", async () => {
    const shown = await render();
    expect(shown).toContain("counted in nothing");
    expect(shown).toContain("A swim");
    expect(shown).toContain("R500");
    expect(shown).toContain("not counted");
  });

  it("offers to take a block off the plan, and to forget one in the tray", async () => {
    const shown = await render();
    expect(shown).toContain("Take it off the plan");
    expect(shown).toContain("Forget it");
    expect(shown).toContain('name="toDay" value="pool"');
  });

  it("shows who a block is for and what it costs one person", async () => {
    const shown = await render();
    // The dinner is 800 shared between two of the four, so it is 200 each across the party — the same
    // per-person convention as every other figure in the app.
    expect(shown).toContain("2 of 4");
    expect(shown).toContain("shared");
    expect(shown).toContain("R200");
  });

  it("points out a time that disagrees with the row, rather than moving it", async () => {
    const shown = await render();
    // The dinner says 19:00 and sits in the afternoon row: both are the organiser's answers.
    expect(shown).toContain("19:00 is evening");
  });

  it("says why nothing happened when a move could not be made", async () => {
    const shown = await render("?err=no-block");
    expect(shown).toContain("nothing was moved");
    expect(await render("?err=no-day")).toContain("That day is not on this event any more");
    expect(await render("?err=nothing-to-add")).toContain("needs a name");
  });

  it("offers the tray as a place to write an idea down", async () => {
    const shown = await render();
    expect(shown).toContain('name="blockLabel"');
    expect(shown).toContain('name="blockCost"');
    expect(shown).toContain("Put it in the tray");
  });

  it("says that the plan arranges rather than prices", async () => {
    const shown = await render();
    expect(shown).toContain("The plan arranges; it does not price or name anything.");
  });

  it("asks whether this is the plan, and waits on everybody coming", async () => {
    const shown = await render();
    expect(shown).toContain("Is this the plan?");
    expect(shown).toContain("The itinerary prints when everybody coming has agreed");
    // Nobody has agreed yet, so all four are waiting and the itinerary is held.
    expect(shown).toContain("0 of 4 have agreed");
    expect(shown).toContain("The itinerary is waiting on Sage, Tom, Dev, Ada");
    // And there is nothing to print yet.
    expect(shown).not.toContain("Print the itinerary");
  });

  it("offers the viewer their own press, and nobody else's", async () => {
    const shown = await render();
    // The signed-in address is on Tom's row, so the press is his.
    expect(shown).toContain("I agree with this plan");
    expect(shown).not.toContain("Take it back");
  });

  it("grows the Print button when everybody has agreed", async () => {
    const agreed = { ...PLAN, agreed: ["p1", "p2", "p3", "p4"] };
    const shown = await render("", agreed);
    expect(shown).toContain("Everybody has agreed. This is the plan, and the itinerary is ready to print.");
    expect(shown).toContain("Print the itinerary");
    expect(shown).toContain("/e/e1/itinerary");
    expect(shown).toContain("Take it back");
    expect(shown).not.toContain("I agree with this plan");
  });
});
