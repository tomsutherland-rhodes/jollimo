import { expect, test, type Page } from "@playwright/test";
import { BOARD, EVENT, reset } from "./board";

// The itinerary at the end.
//
// The Plan is where the trip is arranged and agreed; this is the artifact that comes out — a
// read-only view with no tab, held until everybody coming has agreed, and offered as a Print
// button on The Plan when they have. These tests hold it to both halves: there is nothing to type
// in, and there is nothing to see until the last agreement lands.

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

test("the itinerary is held until the last agreement, and prints when it lands", async ({ page }) => {
  // The fixture arrives agreed, so the artifact is there to read.
  await expect(day(page, 1)).toBeVisible();

  // Taking one agreement back on The Plan holds it again.
  await page.goto(BOARD);
  await page.getByRole("button", { name: "Take it back" }).click();
  await expect(page.getByText("3 of 4 have agreed")).toBeVisible();

  await page.goto(ITINERARY);
  await expect(page.getByRole("heading", { name: "Not printed yet" })).toBeVisible();
  await expect(day(page, 1)).toHaveCount(0);

  // And the last agreement prints it again, through The Plan's own button.
  await page.goto(BOARD);
  await page.getByRole("button", { name: "I agree with this plan" }).click();
  await expect(page.getByText("Everybody has agreed")).toBeVisible();
  await page.getByRole("link", { name: "Print the itinerary" }).click();
  await expect(day(page, 1)).toBeVisible();
});
