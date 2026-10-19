import { describe, expect, it } from "vitest";
import {
  OFFICES,
  committeeOf,
  officeOf,
  seatsFilled,
  withCoopted,
  withOffice,
  withoutCoopted,
  type Committee,
} from "@/lib/committee";

// The committee: five offices, and the people coopted for a skill.
//
// The distinction this file exists to keep: a WORK AREA (`pack.roles`) is who to ask about the fire, and a
// committee office is who chairs the meeting. They are different questions, they are stored separately, and
// a small committee's characteristic failure — one person quietly holding two offices — is a rule here.

const empty = (): Committee => committeeOf({ committee: undefined });

describe("reading a committee off a pack", () => {
  it("always has the five offices, in the order a committee reads out", () => {
    const committee = empty();
    expect(committee.offices.map((office) => office.label)).toEqual([
      "Chairman",
      "Secretary",
      "Communications",
      "Marketing & advertising",
      "Treasurer",
    ]);
    expect(OFFICES).toHaveLength(5);
  });

  it("fills an empty seat rather than refusing an event with no committee", () => {
    expect(empty().offices.every((office) => office.personId === "")).toBe(true);
    expect(seatsFilled(empty())).toBe(0);
  });

  it("keeps what the pack already said, and adds an office that did not exist when it was written", () => {
    const committee = committeeOf({
      committee: { offices: [{ key: "chairman", label: "Chair", personId: "p1" }], coopted: [] },
    });
    // The pack's own seat, under the engine's label.
    expect(officeOf(committee, "p1")?.key).toBe("chairman");
    expect(committee.offices.find((office) => office.key === "chairman")?.label).toBe("Chairman");
    expect(committee.offices.find((office) => office.key === "treasurer")?.personId).toBe("");
  });

  it("ignores a coopted row that is not a person", () => {
    const committee = committeeOf({
      committee: { offices: [], coopted: [{ id: "", name: "", skill: "" }, { id: "c1", name: "Sam", skill: "sound" }] },
    });
    expect(committee.coopted).toHaveLength(1);
  });
});

describe("filling a seat", () => {
  it("puts a person on an office and counts it", () => {
    const committee = withOffice(empty(), "treasurer", "p4");
    expect(officeOf(committee, "p4")?.key).toBe("treasurer");
    expect(seatsFilled(committee)).toBe(1);
  });

  it("empties a seat when the answer is nobody", () => {
    const filled = withOffice(empty(), "treasurer", "p4");
    const emptied = withOffice(filled, "treasurer", null);
    expect(officeOf(emptied, "p4")).toBeNull();
    expect(seatsFilled(emptied)).toBe(0);
  });

  it("takes the office off their other seat too, because one person is one office", () => {
    // The characteristic failure of a small committee: the treasurer is also the chairman, nobody notices,
    // and two questions end up with one answer.
    const first = withOffice(empty(), "chairman", "p1");
    const second = withOffice(first, "treasurer", "p1");

    expect(second.offices.find((office) => office.key === "chairman")?.personId).toBe("");
    expect(second.offices.find((office) => office.key === "treasurer")?.personId).toBe("p1");
    expect(seatsFilled(second)).toBe(1);
  });

  it("lets one person be moved from one office to another without a gap in between", () => {
    const start = withOffice(empty(), "secretary", "p2");
    const moved = withOffice(start, "communications", "p2");
    expect(officeOf(moved, "p2")?.key).toBe("communications");
    expect(seatsFilled(moved)).toBe(1);
  });

  it("does nothing for an office the constitution does not have", () => {
    const committee = empty();
    expect(withOffice(committee, "vice-chairman", "p1")).toBe(committee);
    expect(seatsFilled(withOffice(committee, "vice-chairman", "p1"))).toBe(0);
  });
});

describe("coopting somebody for a skill", () => {
  it("adds them with what they were brought in for", () => {
    const committee = withCoopted(empty(), { id: "c1", name: "Sam", skill: "sound and lighting" });
    expect(committee.coopted).toEqual([{ id: "c1", name: "Sam", skill: "sound and lighting" }]);
    // Coopted is NOT a seat: five offices, still nobody in them.
    expect(seatsFilled(committee)).toBe(0);
  });

  it("refuses a nameless cooption rather than storing a blank row", () => {
    const committee = empty();
    expect(withCoopted(committee, { id: "c1", name: "  ", skill: "design" })).toBe(committee);
  });

  it("keeps a cooption with no skill, because a name is the whole requirement", () => {
    const committee = withCoopted(empty(), { id: "c1", name: "Ada", skill: "" });
    expect(committee.coopted).toHaveLength(1);
    expect(committee.coopted[0].skill).toBe("");
  });

  it("takes them off by id, and leaves the others", () => {
    const both = withCoopted(withCoopted(empty(), { id: "c1", name: "Sam", skill: "sound" }), {
      id: "c2",
      name: "Ada",
      skill: "design",
    });
    const one = withoutCoopted(both, "c1");
    expect(one.coopted.map((person) => person.name)).toEqual(["Ada"]);
  });

  it("trims, and caps, what people type", () => {
    const committee = withCoopted(empty(), { id: "c1", name: `  ${"x".repeat(200)}  `, skill: "  design  " });
    expect(committee.coopted[0].name).toHaveLength(80);
    expect(committee.coopted[0].skill).toBe("design");
  });
});
