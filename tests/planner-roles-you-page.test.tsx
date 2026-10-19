import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { pressPath } from "@/lib/planner/press";
import type { TripPack } from "@/lib/planner/types";

// Somebody's own page, rendered — the half of a role that makes it a role.
//
// "A role nobody knows they have is not a role": naming somebody on the People page is only half of
// it, and the other half is that the person is told, on the page they were already sent. This is the
// same page the press links open, so what is asserted here is that the area is on it, that it is
// above everything they are being asked to answer, and that nothing else about the plan came with it.

const h = vi.hoisted(() => ({ event: null as Record<string, unknown> | null }));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({ findOne: async () => h.event }),
}));

// The page imports the planner's stylesheet, which is a page's business and not a test's: there is no
// PostCSS pipeline here, and nothing asserted below is in it.
vi.mock("@/components/planner/planner.css", () => ({}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT FOUND");
  },
}));

const { default: YouPage } = await import("@/app/you/[token]/page");

const PLAN: TripPack = {
  slug: "e1",
  name: "Fifty in the garden",
  year: 2026,
  startMonth: 11,
  startDay: 14,
  you: 1,
  friends: 2,
  rosterModel: "sets-v1",
  participants: [
    { id: "p1", name: "Sue" },
    { id: "p2", name: "Pete" },
  ],
  party: { participantIds: ["p1", "p2"] },
  currency: { code: "ZAR", symbol: "R", name: "rand" },
  days: [{ city: "Our place", title: "The BBQ", items: [{ time: "13:30", label: "Eat", cost: 100, kind: "food" }] }],
  roles: { Money: "p1", "The fire": "p2" },
};

const event = (data: unknown): Record<string, unknown> => ({
  id: "e1",
  accountId: "acct-1",
  name: "Fifty in the garden",
  module: "bbq",
  type: "bbq",
  audience: "us",
  date: "2026-11-14",
  endDate: "2026-11-14",
  days: 1,
  place: "Our place",
  headcount: 2,
  currency: "ZAR",
  data,
  createdAt: "2026-01-01T00:00:00.000Z",
});

/** Rendered as prose: React's node separators and entity escapes are markup, not what a reader sees. */
const txt = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'");

async function render(who: string, data: unknown = PLAN, as?: string): Promise<string> {
  h.event = event(data);
  const token = (pressPath("e1", who) ?? "").replace("/you/", "");
  const ui = await YouPage({
    params: Promise.resolve({ token }),
    searchParams: Promise.resolve(as ? { as } : {}),
  });
  return txt(renderToStaticMarkup(ui));
}

describe("what one person is told they are on", () => {
  it("says You're on the area they are answerable for", async () => {
    const shown = await render("p1");
    expect(shown).toContain("You're on Money");
    expect(shown).toContain("that is your area");
  });

  it("says nothing about what they are not on, including somebody else's area", async () => {
    const shown = await render("p1");
    expect(shown).not.toContain("You're on The fire");
    // And nothing of the thirteen areas nobody has: this page is one person's, and a wall of gaps is
    // the People page's job rather than theirs.
    expect(shown).not.toContain("Nobody looking after it yet");
  });

  it("names several areas as several, and says so in the plural", async () => {
    const both: TripPack = { ...PLAN, roles: { Money: "p1", Invites: "p1", "The fire": "p2" } };
    const shown = await render("p1", both);

    expect(shown).toContain("You're on Money and Invites");
    expect(shown).toContain("those are your areas");
  });

  it("says nothing at all for somebody who is on nothing", async () => {
    // Which is most people on most events. A page that said "you are on nothing" would be inventing a
    // fault out of an ordinary state.
    const shown = await render("p2", { ...PLAN, roles: {} });
    expect(shown).not.toContain("You're on");
  });

  it("tells the proxy the same thing, because the proxy is answering for that person", async () => {
    const shown = await render("p1", PLAN, "proxy");
    expect(shown).toContain("Answering for Sue");
    expect(shown).toContain("You're on Money");
  });
});

describe("a plan written before participants existed", () => {
  // THE PEOPLE PAGE MINTS LINKS FROM THE ROSTER, and rosterFor() derives "legacy-person-N" from
  // friends/you for a pack that never stored one. This page used to read the stored array alone, so
  // every link on an older event opened on "You are not on this trip" — the page was looking in a list
  // that had never been written. The link was signed for a person the roster has; only the lookup was
  // wrong.
  const legacy: TripPack = {
    slug: "e1",
    name: "A weekend away",
    year: 2026,
    startMonth: 11,
    startDay: 14,
    you: 1,
    friends: 1,
    currency: { code: "ZAR", symbol: "R", name: "rand" },
    days: [
      {
        city: "Cape Town",
        title: "The day",
        items: [{ label: "Dinner", cost: 200, kind: "food" }],
      },
    ],
  };

  it("finds the person its link was signed for", async () => {
    const shown = await render("legacy-person-2", legacy);
    expect(shown).not.toContain("You are not on this trip");
    expect(shown).toContain("Person 2");
  });

  it("does the same for the host's own slot", async () => {
    const shown = await render("legacy-person-1", legacy);
    expect(shown).not.toContain("You are not on this trip");
    expect(shown).toContain("Hello You");
  });

  it("says the name is still a placeholder, because on a handed-over link it is not a greeting", async () => {
    const shown = await render("legacy-person-2", legacy);
    expect(shown).toContain("If that is not your name");
  });
});
