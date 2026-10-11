import { describe, expect, it } from "vitest";
import {
  ROLE_LABELS,
  emptyRoles,
  holderOf,
  isRoleLabel,
  roleGaps,
  roleList,
  rolesFromForm,
  rolesHeldBy,
  rolesOf,
  withRole,
  withoutRole,
} from "@/lib/planner/roles";
import { removeParticipant } from "@/lib/planner/sets";
import type { TripPack } from "@/lib/planner/types";
import { validatePack } from "@/lib/planner/validate";

// Roles: one person, one area, for the whole event.
//
// Four claims are worth a test rather than a browser. That a role is parsed out of whatever the pack
// happens to hold, because a jsonb column holds whatever is in it. That the FIXED LIST is what the
// page is built from, so the areas nobody has taken are visible rather than missing. That one person
// can hold several and one role can only have one person. And that a role pointing at somebody who
// is not on the roster is an error — the engine's own rule about who may be named, one level up from
// a block owner.

const ROSTER = [
  { id: "p1", name: "Sue" },
  { id: "p2", name: "Pete" },
  { id: "p3", name: "Ada" },
];

const PLAN: TripPack = {
  slug: "e1",
  name: "The fiftieth",
  year: 2026,
  startMonth: 11,
  startDay: 14,
  you: 1,
  friends: 2,
  participants: ROSTER,
  party: { participantIds: ["p1", "p2", "p3"] },
  currency: { code: "ZAR", symbol: "R", name: "rand" },
  days: [{ city: "Our place", title: "The BBQ", items: [{ time: "13:30", label: "Eat", cost: 100, kind: "food" }] }],
};

const withRoles = (roles: Record<string, string>): TripPack => ({ ...PLAN, roles });

const form = (fields: Record<string, string | string[]>): FormData => {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    for (const one of Array.isArray(value) ? value : [value]) fd.append(key, one);
  }
  return fd;
};

describe("what the pack holds", () => {
  it("reads the roles, and finds none on a plan that has never had any", () => {
    expect(rolesOf(PLAN)).toEqual({});
    expect(rolesOf(withRoles({ Money: "p1" }))).toEqual({ Money: "p1" });
  });

  it("refuses to read a role that is not a participant id, rather than showing it", () => {
    // The column is jsonb, so it holds whatever is in it: a role whose holder is not a string is not
    // a role anybody has. An EMPTY ONE IS KEPT, because that is how a seed writes down an area with
    // nobody on it — it reads as a gap, and dropping it here would hide the gap from every page.
    expect(rolesOf({ ...PLAN, roles: { Money: "", Host: 7 } as unknown as Record<string, string> })).toEqual({
      Money: "",
    });
    // And an empty one is nobody, whichever way it is asked.
    expect(holderOf({ ...PLAN, roles: { Money: "" } }, "Money")).toBeNull();
    expect(rolesHeldBy({ ...PLAN, roles: { Money: "", Host: "" } }, "")).toEqual([]);
  });

  it("says who is on one area, and what one person is on", () => {
    const plan = withRoles({ Money: "p1", Invites: "p2", "Chief of the tongs": "p1" });

    expect(holderOf(plan, "Money")).toBe("p1");
    expect(holderOf(plan, "The weather")).toBeNull();
    // ONE PERSON MAY HOLD SEVERAL, and the order they come back in is the order they were written.
    expect(rolesHeldBy(plan, "p1")).toEqual(["Money", "Chief of the tongs"]);
    expect(rolesHeldBy(plan, "p3")).toEqual([]);
  });
});

describe("the list of areas", () => {
  it("is the thirteen the app knows and no synonyms of them", () => {
    expect(ROLE_LABELS).toEqual([
      "Host",
      "Money",
      "Invites",
      "Food",
      "The fire",
      "Drinks",
      "Setup",
      "Who eats what",
      "The kids",
      "Lifts",
      "The weather",
      "Clearing up",
      "Photos",
    ]);

    // The words a committee would use are not in the list, and there is no way to say them through a
    // fixed option: the escape hatch is somebody's own words, not a synonym offered by the app.
    for (const word of ["Chair", "Treasurer", "Secretary", "Committee", "Agenda", "Minutes", "Sub-committee"]) {
      expect(ROLE_LABELS as readonly string[]).not.toContain(word);
      expect(isRoleLabel(word)).toBe(false);
    }
  });

  it("draws every area, in order, and says which ones nobody has", () => {
    const list = roleList(withRoles({ Money: "p1" }), ROSTER);

    // Thirteen fixed plus nothing: a plan that has never heard of a role still gets all thirteen,
    // because that is what makes a gap visible.
    expect(list.map((held) => held.role)).toEqual([...ROLE_LABELS]);
    expect(list[1]).toEqual({ role: "Money", person: { id: "p1", name: "Sue" }, fixed: true });

    // The twelve nobody is on, and the one they are.
    expect(roleGaps(withRoles({ Money: "p1" }), ROSTER)).toEqual(ROLE_LABELS.filter((role) => role !== "Money"));
    expect(roleGaps(PLAN, ROSTER)).toEqual([...ROLE_LABELS]);
  });

  it("puts somebody's own words after the fixed list rather than among it", () => {
    const list = roleList(withRoles({ Money: "p1", "Runs the raffle": "p3" }), ROSTER);

    expect(list).toHaveLength(ROLE_LABELS.length + 1);
    expect(list[list.length - 1]).toEqual({
      role: "Runs the raffle",
      person: { id: "p3", name: "Ada" },
      fixed: false,
    });
    // And an extra is not a gap: nobody has to be on somebody's own idea of an area.
    expect(roleGaps(withRoles({ "Runs the raffle": "p3" }), ROSTER)).toEqual([...ROLE_LABELS]);
  });

  it("shows a role pointing at a stranger as nobody, as well as refusing it", () => {
    // Drawn as a gap so the page cannot show a name that is not on the roster — validate.ts refuses
    // the same plan, and the two answers have to agree about what is on the page.
    const list = roleList(withRoles({ Money: "somebody-who-left" }), ROSTER);
    expect(list.find((held) => held.role === "Money")).toEqual({ role: "Money", person: null, fixed: true });
  });
});

describe("writing a role", () => {
  it("gives one area to one person and keeps whatever else they were on", () => {
    const plan = withRole(withRole(PLAN, "Money", "p1"), "Invites", "p1");
    expect(rolesHeldBy(plan, "p1")).toEqual(["Money", "Invites"]);
  });

  it("moves an area rather than letting two people hold it", () => {
    // One person per role is what a Record of role → id means, and it is the whole rule: there is no
    // state in which two people are answerable for the money.
    const plan = withRole(withRole(PLAN, "Money", "p1"), "Money", "p2");
    expect(holderOf(plan, "Money")).toBe("p2");
    expect(rolesHeldBy(plan, "p1")).toEqual([]);
  });

  it("takes a role off, and writes nothing for a blank role or a blank person", () => {
    const plan = withRoles({ Money: "p1", Invites: "p2" });
    expect(rolesOf(withoutRole(plan, "Money"))).toEqual({ Invites: "p2" });

    expect(rolesOf(withRole(plan, "   ", "p1"))).toEqual(rolesOf(plan));
    expect(rolesOf(withRole(plan, "The fire", "  "))).toEqual(rolesOf(plan));
  });

  it("reads the roles off the roster's own form, one tick per area per person", () => {
    const roles = rolesFromForm(
      form({
        participantId: ["p1", "p2", "p3"],
        "role-p1": "Money",
        "role-p2": ["Host", "Invites"],
        "roleOther-p2": "Chief of the tongs",
        "roleOther-p3": "",
      }),
      ROSTER,
    );

    // Ticks are read in the order the page drew them, which is the app's own order; the box beside
    // them is not read at all once anything is ticked.
    expect(roles).toEqual({ Money: "p1", Host: "p2", Invites: "p2" });
  });

  it("reads the box when nothing is ticked, and nobody when neither is filled in", () => {
    const roles = rolesFromForm(
      form({
        participantId: ["p1", "p2", "p3"],
        "roleOther-p1": "Chief of the tongs",
        "roleOther-p2": "   ",
        "role-p3": "The fire",
      }),
      ROSTER,
    );

    // One area of somebody's own at a time, which is the ceiling said out loud rather than hidden:
    // the ticks win when there are any, and an empty row is an area nobody is on.
    expect(roles).toEqual({ "Chief of the tongs": "p1", "The fire": "p3" });
  });

  it("reads only the people the same submit left on the roster", () => {
    // Sue's row posts her id, her ticks and her box even when her Remove is the button that was
    // pressed — a submit cannot hide the rest of its own form — so the parse is given the roster the
    // write is actually saving, and an area cannot come back onto somebody who has just left.
    const posted = form({
      participantId: ["p1", "p3"],
      "role-p1": "Money",
      removeParticipant: "0",
      "roleOther-p3": "Runs the raffle",
    });

    // Read against the roster as posted, both rows are there — which is why the caller hands it the
    // roster AFTER the removal rather than the one the page was drawn with.
    expect(rolesFromForm(posted, [ROSTER[0], ROSTER[2]])).toEqual({ Money: "p1", "Runs the raffle": "p3" });
    // And with Sue gone: her area is nobody's, and Ada's words are kept.
    expect(rolesFromForm(posted, [ROSTER[2]])).toEqual({ "Runs the raffle": "p3" });
  });

  it("gives an area to the first person the form named it for, when the plan held nobody", () => {
    // One person per area is what the model says, so two rows ticking the same one is not a state the
    // plan can hold. With nobody on it, the one nearer the top of the list has it.
    const roles = rolesFromForm(
      form({ participantId: ["p1", "p2"], "role-p1": "Money", "role-p2": "Money" }),
      ROSTER,
    );
    expect(roles).toEqual({ Money: "p1" });
  });

  it("moves an area to the row that asked for it, and leaves the holder's own tick alone", () => {
    // The page posts the plan's own state back: Sue's tick on Drinks comes with the form because the
    // page drew it, so a save that read the first claimant would give Tom's press to Sue. The row
    // that CHANGED is the one that wins, and a row saying what the plan already says is not a grab.
    const moving = rolesFromForm(
      form({ participantId: ["p1", "p2"], "role-p1": "Drinks", "role-p2": "Drinks" }),
      ROSTER,
      { Drinks: "p1" },
    );
    expect(moving).toEqual({ Drinks: "p2" });

    // And with nobody new asking, the area stays exactly where it was.
    const staying = rolesFromForm(form({ participantId: ["p1", "p2"], "role-p1": "Drinks" }), ROSTER, {
      Drinks: "p1",
    });
    expect(staying).toEqual({ Drinks: "p1" });

    // An area the plan held and no row ticked is NOBODY's, rather than staying with the last name.
    expect(rolesFromForm(form({ participantId: ["p1", "p2"] }), ROSTER, { Drinks: "p1" })).toEqual({});
  });

  it("reads somebody's own words as a claim of their own, not as a second slot", () => {
    // The same rule for the box: typing an area for one person takes it off whoever had it, and a
    // person who stops having their own area loses it rather than keeping a stale one.
    const moved = rolesFromForm(
      form({ participantId: ["p1", "p2"], "roleOther-p2": "Chief of the tongs" }),
      ROSTER,
      { "Chief of the tongs": "p1" },
    );
    expect(moved).toEqual({ "Chief of the tongs": "p2" });

    const givenUp = rolesFromForm(form({ participantId: ["p1", "p2"] }), ROSTER, { "Chief of the tongs": "p1" });
    expect(givenUp).toEqual({});
  });
});

describe("the engine's own rules about roles", () => {
  it("passes a plan whose roles name the people on it", () => {
    const problems = validatePack(withRoles({ Money: "p1", "Chief of the tongs": "p3" }));
    expect(problems.filter((p) => p.level === "error")).toEqual([]);
  });

  it("refuses a role pointing at somebody who is not on the roster", () => {
    // The same rule as a stranger's answer and a stranger's block ownership: a name against work the
    // roster says is not coming is a plan with nobody to ask.
    const problems = validatePack(withRoles({ Money: "nobody-knows-them" }));
    const errors = problems.filter((p) => p.level === "error");

    expect(errors).toHaveLength(1);
    expect(errors[0].where).toBe('roles["Money"]');
    expect(errors[0].message).toContain("not on the roster");
  });

  it("refuses a role with no name, which is a line that looks like a job", () => {
    const problems = validatePack({ ...PLAN, roles: { "   ": "p1" } });
    const errors = problems.filter((p) => p.level === "error");

    expect(errors.map((p) => p.where)).toEqual(["roles"]);
    expect(errors[0].message).toContain("no name");
  });

  it("warns rather than refuses when the roles have no roster to be shown against", () => {
    // A pack written before rosters existed has anonymous slots and no ids, so the roles cannot be
    // shown against anybody — the same thing checkOwner() warns about, and not a fault in the data.
    const anonymous: TripPack = { ...PLAN, participants: undefined, party: undefined, friends: 3 };
    const problems = validatePack({ ...anonymous, roles: { Money: "person-1" } });

    expect(problems.filter((p) => p.level === "error")).toEqual([]);
    expect(problems.some((p) => p.level === "warning" && p.where === "roles")).toBe(true);
  });

  it("says nothing at all about a plan with no roles on it", () => {
    expect(validatePack(PLAN).filter((p) => p.where.startsWith("roles"))).toEqual([]);
  });

  it("takes the roles off somebody who comes off the roster", () => {
    // removeParticipant purges every explicit reference, and a role is one: leaving it behind would
    // be an id nothing displays and a plan validate.ts refuses.
    const plan = removeParticipant(withRoles({ Money: "p1", Invites: "p2" }), "p1");

    expect(rolesOf(plan)).toEqual({ Invites: "p2" });
    expect(validatePack(plan).filter((p) => p.level === "error")).toEqual([]);
  });
});

describe("the areas a seed leaves empty", () => {
  it("names all thirteen and puts nobody on any of them", () => {
    const roles = emptyRoles();
    expect(Object.keys(roles)).toEqual([...ROLE_LABELS]);
    expect(Object.values(roles).every((id) => id === "")).toBe(true);

    // Which reads as thirteen gaps and no names, rather than as thirteen roles nobody can see.
    const plan = { ...PLAN, roles };
    expect(roleGaps(plan, ROSTER)).toEqual([...ROLE_LABELS]);
    expect(roleList(plan, ROSTER).every((held) => held.person === null)).toBe(true);
  });
});
