import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ROLE_LABELS } from "@/lib/planner/roles";

// The People page, rendered.
//
// One page, three cards, in answering order: who is coming, how the money groups them, and who
// can get in. The store and the session are faked exactly as tests/planner-editor-page.test.tsx
// fakes them, and lib/members is faked too — its link-making talks to Supabase, which a page
// rendered in a test has none of. The square code is the real thing, which is the point: it is
// generated on the server and needs no script.

const h = vi.hoisted(() => ({
  event: null as Record<string, unknown> | null,
  members: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/auth", () => ({
  getSession: async () => ({ account: { id: "acct-1" }, email: "tom@example.com", userId: "acct-1" }),
}));

vi.mock("@/lib/store", () => ({
  getStore: async () => ({
    findOne: async () => h.event,
    // The roster card is edited through openForEdit(), which reads the row itself — the undo point is
    // one of its columns — so the fake store answers that read too.
    get: async () => h.event,
    list: async () => (h.event ? [h.event] : []),
    update: async (_table: string, _id: string, patch: Record<string, unknown>) => patch,
    insert: async (_table: string, row: unknown) => row,
  }),
}));

vi.mock("@/lib/members", () => ({
  membersOf: async () => h.members,
  ownerForEvent: async () => ({ name: "Tom", email: "tom@example.com" }),
  normaliseEmail: (email: unknown) => String(email ?? "").trim().toLowerCase(),
  looksLikeEmail: (value: unknown) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? "").trim()),
  inviteMember: async () => ({}),
  removeMember: async () => true,
  membership: async () => null,
  claimInvitations: async () => 0,
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT FOUND");
  },
}));

const { default: PeoplePage } = await import("@/app/(app)/e/[id]/people/page");

/** What a reader sees: React's node separators and entity escapes are markup, not prose. */
const txt = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'");

const event = (data: unknown, type = "travel"): Record<string, unknown> => ({
  id: "e1",
  accountId: "acct-1",
  name: "Christmas in Shanghai",
  module: type,
  type,
  date: "2026-12-23",
  endDate: "2026-12-27",
  days: 5,
  place: "Shanghai",
  headcount: 4,
  currency: "CNY",
  data,
  createdAt: "2026-01-01T00:00:00.000Z",
});

const PLAN = {
  slug: "e1",
  name: "Christmas in Shanghai",
  year: 2026,
  startMonth: 12,
  startDay: 23,
  rosterModel: "sets-v1",
  you: 1,
  friends: 3,
  participants: [
    { id: "p1", name: "Sage", email: "sage@example.com" },
    { id: "p2", name: "Tom" },
    { id: "p3", name: "Dev" },
    { id: "p4", name: "Ada" },
  ],
  party: { participantIds: ["p1", "p2", "p3", "p4"] },
  currency: { code: "CNY", symbol: "¥", name: "yuan" },
  budget: {
    categories: [{ id: "stay", label: "Accommodation", color: "#17756b", source: "lodging" }],
  },
  days: [{ city: "Shanghai", title: "Day one", items: [{ label: "Dinner", cost: 100, kind: "food" }] }],
  groups: [{ id: "g1", name: "From Beijing", participantIds: ["p1", "p2"] }],
};

async function render(data: unknown, search: Record<string, string> = {}, type = "travel"): Promise<string> {
  h.event = event(data, type);
  const ui = await PeoplePage({
    params: Promise.resolve({ id: "e1" }),
    searchParams: Promise.resolve(search),
  });
  return txt(renderToStaticMarkup(ui));
}

describe("the people page", () => {
  it("holds the three cards, in answering order", async () => {
    const shown = await render(PLAN);
    expect(shown.indexOf("Who is coming")).toBeGreaterThan(-1);
    expect(shown.indexOf("Custom cost-sharing groups")).toBeGreaterThan(shown.indexOf("Who is coming"));
    expect(shown.indexOf("Planners")).toBeGreaterThan(shown.indexOf("Custom cost-sharing groups"));
  });

  it("draws the roster with a name and an email on every row", async () => {
    const shown = await render(PLAN);
    for (const id of ["p1", "p2", "p3", "p4"]) {
      expect(shown, id).toContain(`name="participantId" value="${id}"`);
    }
    expect(shown).toContain('name="participantEmail"');
    expect(shown).toContain('value="sage@example.com"');
  });

  it("offers the bridge only where it can be taken — an email, and not on the event already", async () => {
    h.members = [
      {
        id: "m1",
        eventId: "e1",
        name: "Sage",
        email: "sage@example.com",
        role: "member",
        userId: null,
        token: "t",
        phone: "",
        isAdmin: false,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ];
    const shown = await render(PLAN);
    // Sage is on the event, so her row says so and offers nothing — no button naming a form, and no
    // form for one to name. (The card's own copy says "Add as a planner" whatever happens, so
    // the thing to count is the id, not the words.)
    expect(shown).toContain("On the event");
    expect(shown).not.toContain("put-on-event-");
    // And the member row offers no link at all: there is nothing on this page to hand over that would
    // let somebody sign in as her. The card below says how she gets in.
    expect(shown).not.toContain("Show their link");
    h.members = [];
  });

  it("gives a row's bridge press a form of its own to name, and draws the form it names", async () => {
    h.members = [];
    const shown = await render(PLAN);

    // THE BUTTON NAMES A FORM RATHER THAN CARRYING THE ROW ITSELF, and that is the whole fix. A
    // submit button cannot say which row it is by carrying the row's id, because React replaces the
    // `name` of a button that has a `formAction` with the action it is encoding — which is how this
    // press came to do nothing at all: the action was handed no `invite` and always answered
    // "nobody to invite". So the button names a form, and that form holds the one thing that says
    // which person. `name="invite"` must not come back.
    expect(shown).not.toContain('name="invite"');
    expect(shown).toContain('form="put-on-event-p1"');

    // AND THE FORM IT NAMES IS DRAWN. One row can take the bridge — Sage has an address and is not
    // on the event yet — and a button naming a form that is not there is a press that does nothing,
    // which is the same bug wearing a different hat. So the two ids are counted rather than trusted:
    // one on the button, one on the form, and no third anywhere.
    expect(shown).toContain('id="put-on-event-p1"');
    expect(shown.match(/put-on-event-/g)).toHaveLength(2);

    // Only the row that can take the bridge has one. Tom is invited by another road, if at all: he
    // is the account this page is being read as, and the rows after him have no address at all.
    expect(shown).not.toContain("put-on-event-p2");
    expect(shown).not.toContain("put-on-event-p3");
    expect(shown).not.toContain("put-on-event-p4");
  });

  it("draws the groups it has, and the form for another", async () => {
    const shown = await render(PLAN);
    expect(shown).toContain("From Beijing");
    expect(shown).toContain("2 people");
    expect(shown).toContain('name="groupName"');
  });

  it("gives every person a tick per area on their own row, and nothing preselected but their own", async () => {
    // A tick per area per person, named by that person's id: a role belongs to a person, and a person
    // can hold several, so the control cannot be a picker — one select holds one of the thirteen, and
    // the second area somebody was on would be dropped by the save meant to keep it.
    const shown = await render({ ...PLAN, roles: { Money: "p1", Host: "p1" } });

    for (const id of ["p1", "p2", "p3", "p4"]) {
      expect(shown, id).toContain(`name="role-${id}"`);
    }
    // Thirteen areas offered on each of the four rows, and the two Sage is on come back ticked.
    expect(shown.match(/name="role-p1"/g)).toHaveLength(ROLE_LABELS.length);
    expect(shown.match(/checked=""/g)).toHaveLength(2);
    expect(shown).toContain('aria-label="Sage, Money" name="role-p1" checked=""');
    expect(shown).toContain('aria-label="Sage, Host" name="role-p1" checked=""');
    // And the row says what they are on without being opened.
    expect(shown).toContain("On Money, Host");
  });

  it("says who is on what, and says out loud which areas nobody has", async () => {
    const shown = await render(PLAN);

    // All thirteen are drawn, whether or not anybody has taken them: that is what makes a gap
    // visible, and it is the same thing the board says about a block nobody has taken on.
    expect(shown).toContain("Who is looking after what?");
    for (const role of ROLE_LABELS) {
      expect(shown, role).toContain(`data-role="${role}"`);
    }
    expect(shown.match(/Nobody looking after it yet/g)).toHaveLength(ROLE_LABELS.length);

    const withRoles = await render({ ...PLAN, roles: { Money: "p1", "Runs the raffle": "p3" } });

    // The person is shown as a name rather than as an id, and that area is no longer a gap.
    expect(withRoles).toMatch(/data-role="Money" data-on="somebody"/);
    expect(withRoles.match(/Nobody looking after it yet/g)).toHaveLength(ROLE_LABELS.length - 1);
    // Somebody's own words are drawn after the thirteen and marked as theirs.
    expect(withRoles).toMatch(/data-role="Runs the raffle" data-on="somebody"/);
    expect(withRoles).toContain("their own words");
  });

  it("keeps somebody's own words in the box, and says what ticking one would do to them", async () => {
    // A role the app has no word for is kept in the box rather than being the app's own word for
    // something. The box is the area of last resort: a family really does have a Chief of the tongs,
    // and a tick above it wins — which the page says in words rather than quietly dropping it.
    const shown = await render({ ...PLAN, roles: { "Chief of the tongs": "p2" } });

    expect(shown).toContain('name="roleOther-p2" value="Chief of the tongs"');
    expect(shown).toContain("Anything ticked above wins");
    expect(shown).toContain("On Chief of the tongs");
  });

  it("says the address is on the event, and hands over no credential", async () => {
    h.members = [
      {
        id: "m1",
        eventId: "e1",
        name: "Sage",
        email: "sage@example.com",
        role: "member",
        userId: null,
        token: "t",
        phone: "",
        isAdmin: false,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ];
    const shown = await render(PLAN, { invited: "m1" });

    expect(shown).toContain("Sage is on the event");
    // How somebody with that address gets in.
    expect(shown).toContain("sage@example.com");
    expect(shown).toContain("jollimo.com");

    // And nothing that could sign anybody in: no token hash, no join url, no square code, no link on
    // the row. This is the whole of the fix — the card used to hold a real Supabase credential.
    expect(shown).not.toContain("token_hash");
    expect(shown).not.toContain("/join?");
    expect(shown).not.toContain("Show their link");
    expect(shown).not.toContain("Hold the square up");
    h.members = [];
  });

  it("has no plan cards for an event whose type is not registered", async () => {
    const shown = await render(null, {}, "birthday");
    expect(shown).not.toContain("Who is coming");
    expect(shown).not.toContain("Custom cost-sharing groups");
    expect(shown).toContain("Planners");
  });
});
