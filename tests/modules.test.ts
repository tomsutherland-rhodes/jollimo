import { describe, expect, it } from "vitest";
import { MODULES, eventPath, moduleFor, seedFor } from "@/lib/modules";
import { TRAVEL } from "@/lib/planner/module";
import { travelPlan } from "@/lib/planner/template";
import { PARTY } from "@/lib/party/module";
import { partyPlan } from "@/lib/party/template";
import { BBQ } from "@/lib/bbq/module";
import { bbqPlan } from "@/lib/bbq/template";
import { HOSTING } from "@/lib/hosting/module";
import { hostingPlan } from "@/lib/hosting/template";

// The set of event types.
//
// Four, and this list is asserted exactly on purpose: it is a tripwire, not a description. A type
// that arrives by accident — an import that pulls a module into the registry, a merge that keeps both
// sides of this file — fails here rather than turning up as a page nobody meant to add. Adding one is
// a deliberate change to this test, which is what makes it worth having.
//
// The party is the second type and the first real test of the abstraction: it is registered beside
// travel, it shares the engine's pages under its own key, and it is the one that brought guests. The
// BBQ is the third, and it brought nothing: it is the evidence for how much of the first two was the
// engine rather than the type, and it was registered by writing a template and a module and adding
// one line to the list below.
//
// HOSTING is the fourth, and it is the first one that is not a day. It is the type that brought
// `defaultDays` — a module saying how long its own kind of thing usually runs, the same bargain as
// `headcount` — and the first to take the packing page the party and the BBQ both refuse.

describe("the event types", () => {
  it("has travel, party, bbq and hosting, and only those four", () => {
    expect(MODULES.map((m) => m.key)).toEqual(["travel", "party", "bbq", "hosting"]);
  });

  it("finds travel, and nothing that is not registered", () => {
    expect(moduleFor("travel")?.name).toBe("Travel");
    expect(moduleFor("party")?.name).toBe("Party");
    expect(moduleFor("bbq")?.name).toBe("BBQ");
    expect(moduleFor("hosting")?.name).toBe("Hosting");
    expect(moduleFor("birthday")).toBeNull();
    expect(moduleFor("trip")).toBeNull();
    expect(moduleFor("")).toBeNull();
  });

  it("describes travel's own pages, the two that write among them", () => {
    // The editor and the board are pages like any other, which is how they reached the tabs without
    // anything generic having to learn that writing exists. The itinerary is deliberately not
    // among them — it is the printed artifact at the end — and neither is the links directory,
    // which went altogether.
    expect(TRAVEL.pages.map((p) => p.segment)).toEqual(["", "board", "budget", "packing"]);
    expect(new Set(TRAVEL.pages.map((p) => p.key)).size).toBe(TRAVEL.pages.length);
  });

  it("gives a party the engine's pages and the one of its own, and no packing", () => {
    // The point of a second type in one assertion: same engine, same words for the same pages, plus
    // guests — and no packing, because a party has no packing list. A module that declared every
    // page the engine owns would be a module that had decided nothing.
    expect(PARTY.pages.map((p) => p.segment)).toEqual(["", "board", "guests", "budget"]);
    expect(new Set(PARTY.pages.map((p) => p.key)).size).toBe(PARTY.pages.length);

    // The words are the engine's words, not a party's own: Plan is Plan on both.
    const words = (mod: typeof PARTY) => mod.pages.map((p) => `${p.segment}:${p.label}`);
    expect(words(PARTY)).toContain("board:Plan");
    // No Days page on any type: it was folded into the plan, which is now the one place a day is
    // written. The assertion is kept as an absence so that re-adding it is a decision, not a drift.
    expect(words(PARTY)).not.toContain("edit:Days");
    expect(words(TRAVEL)).toContain("board:Plan");
    expect(words(TRAVEL)).not.toContain("edit:Days");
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

  it("builds one day for a party, however many days the event claims", () => {
    // A party is a day. The create form makes one-day events, and this is the module's answer even
    // if it is asked for a week: the shape of a party rather than the first day of a holiday.
    const built = PARTY.build?.({
      name: "Gran's 80th",
      date: "2026-08-15",
      days: 1,
      headcount: 40,
      currency: "ZAR",
    });
    expect(built).toEqual(
      partyPlan({ name: "Gran's 80th", date: "2026-08-15", days: 1, headcount: 40, currency: "ZAR" }),
    );
    expect((built as { days: unknown[] }).days).toHaveLength(1);
  });

  it("gives a BBQ the engine's pages, the guests page, and no packing either", () => {
    // The third type's pages are the second's, which is the finding this type exists to produce: the
    // pages were the engine's all along and the module is only the list of which of them it shows.
    expect(BBQ.pages.map((p) => p.segment)).toEqual(["", "board", "guests", "budget"]);
    expect(new Set(BBQ.pages.map((p) => p.key)).size).toBe(BBQ.pages.length);
    expect(BBQ.pages.some((p) => p.segment === "packing")).toBe(false);

    // And the words are the engine's on all three, not a fourth set of them.
    const words = (mod: typeof BBQ) => mod.pages.map((p) => `${p.segment}:${p.label}`);
    for (const mod of [TRAVEL, PARTY, BBQ]) {
      expect(words(mod)).toContain("board:Plan");
      expect(words(mod)).not.toContain("edit:Days");
    }
  });

  it("builds one day for a BBQ, from the BBQ's own template", () => {
    const built = BBQ.build?.({
      name: "Fifty in the garden",
      date: "2026-11-14",
      days: 1,
      headcount: 5,
      currency: "ZAR",
    });
    expect(built).toEqual(
      bbqPlan({ name: "Fifty in the garden", date: "2026-11-14", days: 1, headcount: 5, currency: "ZAR" }),
    );
    expect((built as { days: unknown[] }).days).toHaveLength(1);
    // A template of its own rather than the party's under another name.
    expect(built).not.toEqual(
      PARTY.build?.({ name: "Fifty in the garden", date: "2026-11-14", days: 1, headcount: 5, currency: "ZAR" }),
    );
  });

  it("builds a week for hosting, shows the packing page, and says how long its type runs", () => {
    const built = HOSTING.build?.({
      name: "Ana comes to stay",
      date: "2026-11-14",
      days: 7,
      headcount: 2,
      currency: "EUR",
    });
    expect(built).toEqual(
      hostingPlan({ name: "Ana comes to stay", date: "2026-11-14", days: 7, headcount: 2, currency: "EUR" }),
    );
    expect((built as { days: unknown[] }).days).toHaveLength(7);

    // The two things this type added rather than reused: a length of its own, which is what makes a
    // visit a week without the form asking, and the packing page the party and the BBQ both refuse.
    expect(HOSTING.defaultDays).toBe(7);
    expect(HOSTING.pages.map((p) => p.segment)).toEqual(["", "board", "budget", "packing"]);
    expect(HOSTING.pages.some((p) => p.segment === "guests")).toBe(false);

    // And a seed of its own rather than the party's under another name.
    expect(built).not.toEqual(
      PARTY.build?.({ name: "Ana comes to stay", date: "2026-11-14", days: 7, headcount: 2, currency: "EUR" }),
    );
  });

  it("seeds a plan of the event's own type, for a row with nothing stored", () => {
    // The fallback in fromEvent.ts used to hand every event the travel skeleton. A party that had
    // never been saved would have opened onto flights, accommodation and a packing list.
    const party = seedFor({
      module: "party",
      name: "Gran's 80th",
      date: "2026-08-15",
      days: 1,
      headcount: 40,
      currency: "ZAR",
    }) as { days: unknown[]; budget?: { categories?: { id: string }[] } };

    expect(party.days).toHaveLength(1);
    expect(party.budget?.categories?.map((c) => c.id)).toEqual(["venue", "food", "music"]);

    const travel = seedFor({
      module: "travel",
      name: "Kyoto",
      date: "2026-04-02",
      days: 3,
      headcount: 2,
      currency: "ZAR",
    }) as { days: unknown[] };

    expect(travel.days).toHaveLength(3);

    // And the third type seeds itself rather than the first type's skeleton, which is the same
    // question asked of a module that arrived after the fallback was fixed.
    const bbq = seedFor({
      module: "bbq",
      name: "Fifty in the garden",
      date: "2026-11-14",
      days: 1,
      headcount: 5,
      currency: "ZAR",
    }) as { days: unknown[]; budget?: { categories?: { id: string }[] } };

    expect(bbq.days).toHaveLength(1);
    expect(bbq.budget?.categories?.map((c) => c.id)).toEqual(["food", "fire", "setup"]);
  });

  it("seeds nothing for a module that builds nothing, and for a type nobody registered", () => {
    // A module that returns nothing leaves its events empty, which is a legitimate choice — and an
    // event naming a type that is not registered has no module to ask.
    expect(seedFor({ module: "birthday", name: "x", date: "2026-01-01", days: 1, headcount: 0, currency: "ZAR" })).toBeNull();
  });

  it("builds an event's address from its id and a page's segment", () => {
    expect(eventPath("abc")).toBe("/e/abc");
    expect(eventPath("abc", "budget")).toBe("/e/abc/budget");
  });
});
