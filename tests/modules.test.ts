import { describe, expect, it } from "vitest";
import { MODULES, eventPath, moduleFor } from "@/lib/modules";
import { TRAVEL } from "@/lib/planner/module";

// The set of event types.
//
// It is empty on purpose: travel is written and working, and it is not registered — the set is a
// decision being made from scratch, not an inheritance from the prototype or from the old product.

describe("the event types", () => {
  it("has none registered", () => {
    // A tripwire rather than a rule. Adding an event type should fail here first, so that changing
    // the set is something somebody chose rather than something that happened.
    expect(MODULES).toEqual([]);
  });

  it("still knows how to look one up, and finds nothing", () => {
    expect(moduleFor("travel")).toBeNull();
    expect(moduleFor("birthday")).toBeNull();
    expect(moduleFor("")).toBeNull();
  });

  it("keeps travel's description with the travel code", () => {
    // The module survives; only its registration went. This is what gets put back into MODULES when
    // travel becomes an event type again.
    expect(TRAVEL.key).toBe("travel");
    expect(TRAVEL.name).toBe("Travel");
    expect(TRAVEL.pages.map((p) => p.segment)).toEqual(["", "itinerary", "budget", "packing", "links"]);
  });

  it("builds an event's address from its id and a page's segment", () => {
    expect(eventPath("abc")).toBe("/e/abc");
    expect(eventPath("abc", "budget")).toBe("/e/abc/budget");
  });
});
