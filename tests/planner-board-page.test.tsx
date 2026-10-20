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
    // openForEdit() reads the row as well as the app's view of the event: the undo point is a column
    // rather than a part of the plan, so the page that offers undo has to be able to see it.
    get: async () => h.event,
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

async function render(search = "", data: unknown = PLAN, extra: Record<string, unknown> = {}): Promise<string> {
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
    ...extra,
  };
  const ui = await BoardPage({
    params: Promise.resolve({ id: "e1" }),
    searchParams: Promise.resolve(search ? Object.fromEntries(new URLSearchParams(search)) : {}),
  });
  return txt(renderToStaticMarkup(ui));
}

describe("the board", () => {
  it("draws a column per day, with a row for every period of it", async () => {
    const shown = await render();
    expect(shown).toContain("Day 1");
    expect(shown).toContain("Day 2");
    expect(shown).toContain("Christmas Eve");
    // EVERY PERIOD IS A ROW, because every period is somewhere a block can be dropped. What an empty
    // period does not carry is a heading or a "Nothing yet": it is a line, and words appear only where
    // something sits on it. There is no tray column any more, and nothing to drop onto but a day.
    expect(shown.match(/class="pl-row"/g)?.length).toBeGreaterThanOrEqual(4);
    expect(shown).toContain(">Morning</span>");
    expect(shown).toContain(">Afternoon</span>");
    expect(shown).not.toContain('data-to-day="pool"');
    expect(shown).toContain("pl-row-dropline");
  });

  it("gives an empty day one plain prompt and an obvious add action", async () => {
    const blank = { ...PLAN, days: [{ city: "Shanghai", title: "Saturday", items: [] }] };
    const shown = await render("", blank);
    expect(shown).toContain("Nothing planned yet.");
    expect(shown).toContain("Add the first thing you want to do.");
    expect(shown).toContain("＋ Add a plan");
    expect(shown.match(/class="pl-row"/g)?.length).toBe(1); // the day's one plain list
    expect(shown).not.toContain(">Morning</span>");
    expect(shown).not.toContain(">Afternoon</span>");
    expect(shown).not.toContain(">Evening</span>");
  });

  it("carries what a drag needs: a handle, and where each thing is", async () => {
    const shown = await render();
    // One grip per PLACED block, named so a screen reader says what it moves. A leftover has none:
    // there is nowhere to drag it to, and its card's Move form is how it goes back onto a day.
    for (const label of ["The long walk", "Dinner", "Market"]) {
      expect(shown, label).toContain(`aria-label="Move ${label}"`);
    }
    // Every draggable says where it is, and every row says where a block can land — the same two
    // positions the menu posts, so the gesture and the form cannot disagree about what they mean.
    expect(shown).toContain('data-from-day="0" data-from-index="0"');
    expect(shown).toContain('data-from-day="0" data-from-index="1"');
    expect(shown).not.toContain('data-from-day="pool"');
    expect(shown).toContain('data-to-day="0" data-to-slot="morning"');
    expect(shown).toContain('data-to-day="1" data-to-slot=""');
  });

  it("says nothing about dragging until the scripts have run", async () => {
    // A grip that does nothing is worse than no grip, so it is hidden in CSS until the client has
    // mounted and marked the board ready. Nothing is marked ready in a static render.
    const shown = await render();
    expect(shown).not.toContain('data-drag-ready="1"');
    expect(shown).toContain("Move to…");
  });

  it("puts timed blocks in their periods and leaves unslotted blocks in the plain list", async () => {
    const shown = await render();
    const morning = shown.indexOf(">Morning<");
    const afternoon = shown.indexOf(">Afternoon<");
    const walk = shown.indexOf("The long walk");
    const dinner = shown.indexOf("Dinner");
    // The walk is in the morning and dinner is in the afternoon; the untimed market is still visible
    // without forcing an empty Anytime section onto the day.
    expect(walk).toBeGreaterThan(morning);
    expect(dinner).toBeGreaterThan(afternoon);
    expect(shown).toContain("Market");
    expect(shown).toContain('data-to-day="1" data-to-slot=""');
    expect(shown).not.toContain(">Anytime</span>");
  });

  it("carries the two positions every gesture needs, on every card", async () => {
    const shown = await render();
    // Day 1's dinner is the second block of that day, and the leftover idea is the first of the pool —
    // the pool is still a real state (an older plan carries one), it is just not a place to put things.
    expect(shown).toContain('name="fromDay" value="0"');
    expect(shown).toContain('name="fromIndex" value="1"');
    expect(shown).toContain('name="fromDay" value="pool"');
    expect(shown).toContain('name="fromIndex" value="0"');
    // And the destination controls a form-driven move needs. The tray is not one of them any more.
    expect(shown).toContain('name="toDay"');
    expect(shown).toContain('name="toSlot"');
    expect(shown).not.toContain('<option value="pool">In the tray</option>');
    for (const row of ["Morning", "Afternoon", "Evening"]) {
      expect(shown, row).toContain(`>${row}</option>`);
    }
    expect(shown).toContain(">Anytime</option>");
  });

  it("says what a leftover costs, and that nothing is counting it", async () => {
    const shown = await render();
    expect(shown).toContain("counted in nothing");
    expect(shown).toContain("Not on a day");
    expect(shown).toContain("A swim");
    expect(shown).toContain("R500");
    expect(shown).toContain("not counted");
  });

  it("takes a block off the plan outright, and keeps the words for a leftover", async () => {
    const shown = await render();
    // Off the plan is a removal now — Undo is the way back — so the button posts the block's own
    // position to forgetBlock rather than moving it to a tray that no longer exists.
    expect(shown).toContain("Take it off the plan");
    expect(shown).toContain("Forget it");
    expect(shown).not.toContain('name="toDay" value="pool"');
  });

  it("shows who a block is for and what it costs one person", async () => {
    const shown = await render();
    // The dinner is 800 shared between two of the four: 400 each, to the two of them. It used to read
    // "200 each" — the same 800 spread over all four — which charged the two people who were not at the
    // dinner for it, and made the figure useless to the two who were.
    expect(shown).toContain("2 of 4");
    expect(shown).toContain("shared");
    expect(shown).toContain("R400");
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
  });

  it("has no tray to write an idea into, and lists leftovers only when there are any", async () => {
    const shown = await render();
    // The tray's own idea form is gone: "＋ Add a plan" on a day is the way to write something down.
    expect(shown).not.toContain('name="blockLabel"');
    expect(shown).not.toContain("Put it in the tray");
    // The fixture still carries one from the tray's day, so it is listed, and says so.
    expect(shown).toContain("Not on a day");

    const tidy = await render("", { ...PLAN, pool: [] });
    expect(tidy).not.toContain("Not on a day");
  });

  it("says that the plan is the only place the plan is written", async () => {
    const shown = await render();
    // The sentence this replaces said the opposite — that the words and the prices were the Days
    // page's — which was true until the two pages became one.
    expect(shown).toContain("Everything about the plan is here and here alone");
  });

  it("asks a block for its name and its price first, and puts the decisions one press down", async () => {
    const shown = await render();

    // The two questions somebody answering a block actually has.
    expect(shown).toContain("What it costs");
    expect(shown).toContain('name="label"');

    // Everything else exists, in a second disclosure rather than in the same row of six controls.
    expect(shown).toContain("data-block-more");
    expect(shown).toContain("what kind of thing, how it is paid, the detail, which part of the day");

    // And the kind is asked in words, not in the engine's. "transport" and "rest" are the words of
    // whoever wrote the engine; this form is for somebody arranging a weekend.
    expect(shown).toContain("Something to do");
    expect(shown).toContain("Food or drink");
    expect(shown).toContain("Getting there");
  });

  it("offers the itinerary, with nothing to pass first", async () => {
    const shown = await render();
    expect(shown).toContain("Open the itinerary");
    expect(shown).toContain("/e/e1/itinerary");
    // There is no agreement to collect and no ceremony to pass: the artifact is one press away, and
    // the page never asks anybody to sign the plan off.
    expect(shown).not.toContain("Is this the plan?");
    expect(shown.toLowerCase()).not.toContain("agree");
  });

  it("still says what is outstanding, as information rather than a gate", async () => {
    const shown = await render();
    // The plan's own two gaps: a block somebody is down for and has not answered, and a block nobody
    // has taken on. Saying them costs nothing and is not a condition of anything.
    expect(shown).toContain("somebody who has not said whether they are in");
    expect(shown).toContain("nobody looking after them yet");
  });

  it("offers the way back when the last change left one, and says a second press undoes it", async () => {
    // A row that has been changed once: the point the write kept is what the page reads to decide
    // whether there is anything to press.
    const shown = await render("", PLAN, {
      undoPoint: { data: { days: [] }, endDate: "2026-12-24", headcount: 2 },
    });
    expect(shown).toContain("Undo the last change");
    expect(shown).toContain("Press it again and the change comes back");
  });

  it("offers no way back for a plan nobody has changed", async () => {
    // Absent undoPoint, which is every event until something is written to its plan — and every row
    // on a database that has not had migration 0034.
    const shown = await render();
    expect(shown).not.toContain("Undo the last change");
    // The card it lives in is still there, so what is missing is the button rather than the card.
    expect(shown).toContain("Open the itinerary");
  });
});
