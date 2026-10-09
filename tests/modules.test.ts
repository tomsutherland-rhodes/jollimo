import { describe, expect, it } from "vitest";
import { MODULES, eventPath, moduleFor } from "@/lib/modules";
import { TRAVEL } from "@/lib/planner/module";
import { travelPlan } from "@/lib/planner/template";

// The set of event types.
//
// Travel is the first and, for now, the only entry — the set was emptied and then started again with
// the module that is finished. The list is asserted exactly, so adding a second one or removing this
// one is a deliberate change rather than something that happened.

describe("the event types", () => {
  it("has travel, and only travel", () => {
    expect(MODULES.map((m) => m.key)).toEqual(["travel"]);
  });

  it("finds travel, and nothing that is not registered", () => {
    expect(moduleFor("travel")?.name).toBe("Travel");
    expect(moduleFor("birthday")).toBeNull();
    expect(moduleFor("trip")).toBeNull();
    expect(moduleFor("")).toBeNull();
  });

  it("describes its own pages, the two that write among them", () => {
    // The editor and the board are pages like any other, which is how they reached the tabs without
    // anything generic having to learn that writing exists. The itinerary is deliberately not
    // among them — it is the printed artifact at the end — and neither is the links directory,
    // which went altogether.
    expect(TRAVEL.pages.map((p) => p.segment)).toEqual(["", "budget", "packing", "board", "edit"]);
    expect(new Set(TRAVEL.pages.map((p) => p.key)).size).toBe(TRAVEL.pages.length);
  });

  it("builds a plan when an event of its type is made", () => {
    const built = TRAVEL.build?.({
      name: "Kyoto",
      date: "2026-04-02",
      days: 4,
      headcount: 3,
      currency: "ZAR",
    });
    expect(built).toBeTruthy();
    expect(Array.isArray((built as { days?: unknown[] }).days)).toBe(true);
    expect((built as { days: unknown[] }).days).toHaveLength(4);
    // And it is the same template, not a second one written for the registry.
    expect(built).toEqual(
      travelPlan({ name: "Kyoto", date: "2026-04-02", days: 4, headcount: 3, currency: "ZAR" }),
    );
  });

  it("builds an event's address from its id and a page's segment", () => {
    expect(eventPath("abc")).toBe("/e/abc");
    expect(eventPath("abc", "budget")).toBe("/e/abc/budget");
  });
});
