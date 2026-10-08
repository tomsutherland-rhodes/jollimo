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
  it("shows a pack that only had a headcount as rows somebody can name", async () => {
    const shown = await render(null);
    expect(shown).toContain("Who is coming");
    // Four people, as the anonymous slots the arithmetic was already dividing between.
    expect(shown).toContain("Person 4");
    // And the event's own count, because the plan does not own a roster yet.
    expect(shown).toContain("How many people");
  });

  it("draws the roster a plan already has, and lets the count field go", async () => {
    const shown = await render(SCOPE);
    for (const name of ["Sage", "Tom", "Dev", "Ada"]) expect(shown, name).toContain(name);
    expect(shown).toContain("4 people");
    // Two places to say how many are coming is one too many, and the list is the one the money uses.
    expect(shown).not.toContain("How many people");
  });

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

  it("carries a name and an id for every row it draws", async () => {
    const shown = await render(SCOPE);
    for (const id of ["p1", "p2", "p3", "p4"]) {
      expect(shown, id).toContain(`name="participantId" value="${id}"`);
    }
    expect(shown).toContain('name="participantName"');
  });

  it("tells the reader what taking somebody off does", async () => {
    const shown = await render(SCOPE);
    expect(shown).toContain("takes them out of every group and every line");
  });
});
