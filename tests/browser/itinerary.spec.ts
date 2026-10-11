import { expect, test, type Page } from "@playwright/test";
import { BOARD, EVENT, reset } from "./board";

// The itinerary.
//
// The Plan is where the trip is arranged; this is the artifact that comes out — a read-only view with
// no tab, reachable from The Plan and readable whenever. These tests hold it to the half that still
// matters: there is nothing to type in, and the plan is on the page with nothing to pass first.

const ITINERARY = `/e/${EVENT}/itinerary`;
const day = (page: Page, n: number) => page.locator(`[data-day="${n}"]`);

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(ITINERARY);
});

test("the itinerary reads as an artifact: the plan, and nothing to type in", async ({ page }) => {
  // No day form, no disclosure to open, no field anywhere — the words are The Plan's to arrange
  // and the Days page's to write, and this page only says them.
  await expect(page.locator('input[name="itemLabel"]')).toHaveCount(0);
  await expect(page.locator('input[name="title"]')).toHaveCount(0);
  await expect(page.getByText("Change this day")).toHaveCount(0);
  await expect(page.locator(".pl-tl-label").first()).toBeVisible();
});

test("the plan is on the page, and The Plan's own link opens it", async ({ page }) => {
  // The fixture has been agreed-to by nobody, because there is nothing to agree to any more: the days
  // are here all the same, and the link that reaches them is one press from the board.
  await expect(day(page, 1)).toBeVisible();

  await page.goto(BOARD);
  await page.getByRole("link", { name: "Open the itinerary" }).click();
  await expect(day(page, 1)).toBeVisible();
});
