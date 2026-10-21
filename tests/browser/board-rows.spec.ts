import { expect, test } from "@playwright/test";
import { BOARD, reset } from "./board";

// ONE WEEK, NOT FOUR LISTS.
//
// Each day column drew its own four period rows, so a column with something in "anytime" was taller than
// one without, and every band below slid down on its own. Measured on a real plan before this was fixed:
// Day 1's morning began 223px below Day 2's, in the same row, on the same screen. The label was uppercase
// and identical in both columns, which is what made it read as a bug rather than as a difference.
//
// The columns now share their row tracks (subgrid), so the test is simply: the same period starts at the
// same height in every column. A future change that goes back to independent columns fails here.

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("every period starts on the same line in every day", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1100 });
  await page.goto(BOARD);

  const bands = await page.evaluate(() => {
    const columns = [...document.querySelectorAll(".pl-board-col:not(.is-add)")];
    const bySlot: Record<string, number[]> = {};
    for (const column of columns) {
      for (const band of column.querySelectorAll("[data-to-slot]")) {
        const slot = band.getAttribute("data-to-slot") || "anytime";
        (bySlot[slot] ??= []).push(Math.round(band.getBoundingClientRect().y));
      }
    }
    return bySlot;
  });

  // The fixture has three days, so every band should appear three times.
  const slots = Object.keys(bands);
  expect(slots.length).toBeGreaterThanOrEqual(4);
  for (const slot of slots) {
    const tops = bands[slot];
    expect(tops.length, slot).toBe(3);
    // One line, not "roughly one line": these are grid tracks.
    expect(new Set(tops).size, `${slot} tops: ${tops.join(", ")}`).toBe(1);
  }
});

test("a day with nothing in a period still lines up with the days that have something", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1100 });
  await page.goto(BOARD);

  // The fixture's first day has an anything-in-the-day block and no morning; the second has a morning.
  // Before the fix that difference moved the whole column; now it is a gap in the right place.
  const firstMorning = await page
    .locator('#day-1 [data-to-slot="morning"]')
    .evaluate((el) => Math.round(el.getBoundingClientRect().y));
  const secondMorning = await page
    .locator('#day-2 [data-to-slot="morning"]')
    .evaluate((el) => Math.round(el.getBoundingClientRect().y));

  expect(firstMorning).toBe(secondMorning);
});

test("a phone does not inherit the shared rows", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BOARD);

  // Stacked, the days are a list: the board is a block, not a grid, so nothing is padded to match a
  // neighbour a screen away. This is the layout that was already right and it must stay that way.
  const display = await page.locator(".pl-board").evaluate((el) => getComputedStyle(el).display);
  expect(display).toBe("block");
});

test("a period is one line across the board, not a box per column", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1100 });
  await page.goto(BOARD);

  const shape = await page.evaluate(() => {
    const board = document.querySelector(".pl-board");
    if (!board) throw new Error("no board");
    const columns = [...board.querySelectorAll(".pl-board-col")].filter((el) => !el.classList.contains("is-add"));
    const bands = [...board.querySelectorAll('.pl-board-col [data-to-slot]')].slice(0, 4);
    const style = getComputedStyle(bands[0]);
    // How far the rules would be from meeting: a gap between columns breaks every line into pieces.
    const seams = columns.slice(0, -1).map((col, i) => {
      const a = col.getBoundingClientRect();
      const b = columns[i + 1].getBoundingClientRect();
      return Math.round(b.left - a.right);
    });
    return {
      seams,
      rule: [style.borderTopWidth, style.borderTopStyle, style.borderTopColor].join(" "),
      radius: style.borderTopLeftRadius,
    };
  });

  // Columns butt up: the line runs through, and the space between days is padding inside them.
  for (const seam of shape.seams) expect(seam).toBe(0);
  // A hairline, not a box.
  expect(shape.rule).toMatch(/^1px solid/);
  expect(shape.radius).toBe("0px");
});