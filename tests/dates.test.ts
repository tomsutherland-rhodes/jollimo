import { describe, expect, it } from "vitest";
import {
  addMonths,
  dayOfMonth,
  daysInMonth,
  isMonth,
  monthGrid,
  monthLabel,
  monthOf,
  weekdayIndex,
} from "@/lib/dates";

// Months, for the calendar.
//
// The grid is 42 dates and nothing else — what a cell is keyed by, and the only place a month can be
// got wrong. It is tested against the calendar rather than against itself: 1 October 2026 is a
// Thursday, so that month's grid starts on Monday 28 September, and a grid one day out would put every
// event in the wrong row while still looking like a calendar.

describe("a month", () => {
  it("comes out of a date", () => {
    expect(monthOf("2026-10-15")).toBe("2026-10");
    expect(monthLabel("2026-10")).toBe("October 2026");
    expect(dayOfMonth("2026-10-15")).toBe(15);
  });

  it("adds months across a year boundary, both ways", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-10", 12)).toBe("2027-10");
    expect(addMonths("2026-10", 0)).toBe("2026-10");
    // And backwards past a year, which the modulo has to survive.
    expect(addMonths("2026-01", -13)).toBe("2024-12");
  });

  it("knows a real month from a typo", () => {
    expect(isMonth("2026-10")).toBe(true);
    expect(isMonth("2026-13")).toBe(false);
    expect(isMonth("2026-00")).toBe(false);
    expect(isMonth("2026-1")).toBe(false);
    expect(isMonth("")).toBe(false);
    expect(isMonth("2026-10-15")).toBe(false);
  });

  it("counts its own days, February included", () => {
    expect(daysInMonth("2026-10")).toBe(31);
    expect(daysInMonth("2026-11")).toBe(30);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2026-02")).toBe(28);
  });
});

describe("the grid a month draws", () => {
  it("is six weeks of seven, starting on a Monday and ending on a Sunday", () => {
    const grid = monthGrid("2026-10");
    expect(grid).toHaveLength(42);
    expect(weekdayIndex(grid[0])).toBe(0);
    expect(weekdayIndex(grid[41])).toBe(6);
  });

  it("starts on the Monday on or before the first, and covers the whole month", () => {
    const grid = monthGrid("2026-10");
    expect(grid[0]).toBe("2026-09-28");
    expect(grid[41]).toBe("2026-11-08");
    expect(grid).toContain("2026-10-01");
    expect(grid).toContain("2026-10-31");
  });

  it("keeps six rows even when a short month starts near the week's edge", () => {
    // The case the fixed 42 exists for: a leap February whose first day is a Tuesday — the tightest
    // real month — would otherwise draw five rows and make the page jump as months were turned.
    const february = monthGrid("2028-02");
    expect(february).toHaveLength(42);
    expect(february[0]).toBe("2028-01-31");
    expect(february).toContain("2028-02-29");
  });

  it("runs in order, one day apart, through a month boundary", () => {
    const grid = monthGrid("2026-11");
    expect(grid[0]).toBe("2026-10-26");
    expect(grid[41]).toBe("2026-12-06");
    for (let i = 0; i < grid.length; i += 1) {
      expect(weekdayIndex(grid[i])).toBe(i % 7);
    }
  });
});
