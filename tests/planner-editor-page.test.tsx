import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The editor's page, rendered.
//
// Nothing else renders this file. The five planner pages take a trip and can be drawn anywhere; the
// editor is the one page that needs a session, a store and an event before it has anything to show —
// and it is also the page with the most controls on it. So the store and the session are faked here
// exactly as tests/planner-actions.test.ts fakes them, and this asserts the thing a compile cannot:
// that the roster rows and the per-line scope controls are really in the markup.

const h = vi.hoisted(() => ({ event: null as Record<string, unknown> | null }));

vi.mock("@/lib/auth", () => ({
  getSession: async () => ({ account: { id: "acct-1" }, email: "tom@example.com", userId: "acct-1" }),
}));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    findOne: async () => h.event,
    // openForEdit() reads the row as well as the app's view of the event: the undo point is a column
    // of it rather than a part of the plan, so every page that opens an event for editing needs this.
    get: async () => h.event,
    list: async () => (h.event ? [h.event] : []),
    update: async (_table: string, _id: string, patch: Record<string, unknown>) => patch,
    insert: async (_table: string, row: unknown) => row,
  }),
}));

// redirect() and notFound() throw in a real request, and both are imported by this page. Here they
// only have to exist: a page that calls either is a page whose render should stop.
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT FOUND");
  },
}));

const { default: EditPage } = await import("@/app/(app)/e/[id]/edit/page");

/** What a reader sees: React's node separators and entity escapes are markup, not prose. */
const txt = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'");

const event = (data: unknown): Record<string, unknown> => ({
  id: "e1",
  accountId: "acct-1",
  name: "Christmas in Shanghai",
  module: "travel",
  type: "travel",
  date: "2026-12-24",
  endDate: "2026-12-26",
  days: 3,
  place: "Shanghai",
  headcount: 4,
  currency: "CNY",
  data,
  createdAt: "2026-01-01T00:00:00.000Z",
});

async function render(data: unknown): Promise<string> {
  h.event = event(data);
  const ui = await EditPage({ params: Promise.resolve({ id: "e1" }) });
  return txt(renderToStaticMarkup(ui));
}

const SCOPE = {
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
  currency: { code: "CNY", symbol: "¥", name: "yuan" },
  budget: {
    categories: [
      { id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" },
      { id: "transport", label: "Transport", color: "#5b7fa6" },
    ],
  },
  days: [
    {
      city: "Shanghai",
      title: "Day one",
      items: [
        {
          time: "09:00",
          label: "Taxi to the hotel",
          cost: 200,
          basis: "once",
          kind: "transport",
          participants: { participantIds: ["p1", "p2"] },
        },
      ],
      lodging: {
        place: "The hotel",
        cost: 900,
        basis: "once",
        participants: { participantIds: ["p1", "p2", "p3"] },
      },
    },
  ],
};

describe("the editor page", () => {
  // The roster card moved to the People page, with everything else about people — its tests moved
  // with it (tests/planner-people-page.test.tsx). What is asserted here is what stayed: the day
  // forms, which still name who each line is for.

  it("says on each line who it is for", async () => {
    const shown = await render(SCOPE);
    // The taxi is for two of the four, the room for three, and the summary is what the row shows
    // closed — so this is the sentence an organiser reads before opening anything.
    expect(shown).toContain("For 2 of 4");
    expect(shown).toContain("For 3 of 4");
  });

  it("offers everybody, and a box for each of them, on every line", async () => {
    const shown = await render(SCOPE);
    expect(shown).toContain('name="itemScopeMode-0"');
    expect(shown).toContain('name="lodgingScopeMode"');
    expect(shown).toContain('name="itemScope-0" value="p3"');
    expect(shown).toContain('name="lodgingScope" value="p4"');
    expect(shown).toContain("Only some of us");
  });
});
