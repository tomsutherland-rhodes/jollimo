import { expect, test } from "@playwright/test";
import { reset } from "./board";

// The cockpit, in a browser.
//
// The grid is server-rendered and made of links, so what a browser adds over the markup tests is the
// two things markup cannot show: that the links go where they claim, and that the same page is usable
// at the width of the phone in somebody's hand. The fixture is the November weekend, which is why
// every test here names the month rather than assuming this one.

test("the month holds the event, and a day opens on what is on it", async ({ page }) => {
  await reset(page);
  await page.goto("/?m=2026-11&d=2026-11-28");

  // The span: the event's three days, named on the first of them. `data-tone` is the module's own
  // description of how it reads — "accent" is the default travel keeps — rather than its key: the
  // calendar stopped keying off module names in CSS, so a fourth type is a module and not a CSS edit.
  await expect(page.locator('.cal-span[data-tone="accent"]').first()).toBeVisible();

  // The day in words — the fixture's Saturday, with its three blocks.
  await expect(page.getByRole("heading", { name: "Saturday, 28 November 2026" })).toBeVisible();
  await expect(page.getByText("3 things on the plan.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Open The Plan/ }).first()).toBeVisible();
});

test("a day cell is a link, and it opens that day", async ({ page }) => {
  await reset(page);
  await page.goto("/?m=2026-11");

  // By its accessible name, which is the whole date — the span across the same day carries the date
  // in its title too, so this says exactly which of the two it means.
  await page.getByRole("link", { name: "Saturday, 28 November 2026", exact: true }).click();
  await expect(page).toHaveURL(/d=2026-11-28/);
  await expect(page.getByRole("heading", { name: "Saturday, 28 November 2026" })).toBeVisible();
});

test("turning the month keeps six weeks of seven", async ({ page }) => {
  await reset(page);
  await page.goto("/?m=2026-11");

  const cells = page.locator(".cal-cell");
  const before = await page.locator(".cal-grid").boundingBox();
  await expect(cells).toHaveCount(42);

  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page).toHaveURL(/m=2026-12/);
  await expect(page.getByRole("heading", { name: "December 2026" })).toBeVisible();
  await expect(cells).toHaveCount(42);

  // The same width, and a height that moves by less than a row. A cell's height is a floor rather
  // than a fixed number — a day with three things on it is taller than an empty one — so the assertion
  // is "the grid did not re-cut itself for another month", which is what a grid that drew five weeks
  // in February would fail.
  const after = await page.locator(".cal-grid").boundingBox();
  expect(after?.width).toBe(before?.width);
  expect(Math.abs((after?.height ?? 0) - (before?.height ?? 0))).toBeLessThan(110);
});

test("the two lists are the planning life, not the month", async ({ page }) => {
  await reset(page);
  // October: a month with nothing in it at all. The lists are still full, because "nobody has said
  // whether they are in" is not a question about October.
  await page.goto("/?m=2026-10");

  await expect(page.getByRole("heading", { name: /Nobody looking after it/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Nobody has said whether they are in/ })).toBeVisible();
  await expect(page.getByText("Firewood").first()).toBeVisible();

  // The tray is on no day, so it is on no list: "A swim" is an idea, not a gap.
  await expect(page.getByText("A swim")).toHaveCount(0);
});

test("on a phone the grid keeps its shape and the day keeps its words", async ({ page }) => {
  await reset(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?m=2026-11&d=2026-11-28");

  const grid = page.locator(".cal-grid");
  await expect(grid).toBeVisible();
  // Seven columns inside the window: a grid that scrolls sideways is a grid nobody reads.
  const box = await grid.boundingBox();
  expect(box?.width ?? 0).toBeLessThanOrEqual(390);
  expect(box?.height ?? 0).toBeGreaterThan(300);

  // The words moved to the day, which is where a phone reads them.
  await expect(page.getByText("3 things on the plan.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Saturday, 28 November 2026" })).toBeVisible();
});
