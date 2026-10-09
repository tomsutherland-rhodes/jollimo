import { expect, test, type Page } from "@playwright/test";
import { BOARD, EVENT, ORIGIN, reset } from "./board";

// Editing where the plan is read.
//
// The itinerary used to be the one page that could not change anything: every field on it belonged to
// the editor, one tab away. It now carries the editor's own day form — the same component, lifted so
// the two cannot drift — inside the day it changes, behind a closed disclosure. These tests are about
// the two things that make that more than a copy: the read view stays a read view, and a save comes
// back HERE rather than throwing the reader into the editor.

const ITINERARY = `/e/${EVENT}/itinerary`;
const day = (page: Page, n: number) => page.locator(`[data-day="${n}"]`);
const openDay = (page: Page, n: number) => day(page, n).locator("summary", { hasText: "Change this day" }).click();

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(ITINERARY);
});

test("the itinerary reads as an itinerary: nothing is open, and no form is in the way", async ({ page }) => {
  // A closed <details> still holds its children in the markup, so the assertion is about what a reader
  // meets: the plan, and nothing open.
  await expect(page.locator("details.pl-change[open]")).toHaveCount(0);
  await expect(page.locator('input[name="itemLabel"]').first()).toBeHidden();
  await expect(page.locator(".pl-tl-label").first()).toBeVisible();
});

test("a day's words can be changed where they are read, and the save comes back here", async ({ page }) => {
  await openDay(page, 2);
  await day(page, 2).locator('input[name="title"]').fill("The long Saturday");
  await day(page, 2).getByRole("button", { name: "Save this day" }).click();

  // Back on the itinerary — NOT thrown into the editor, which is what `back` is for — on the day that
  // was saved. The day is named in the address because a redirect to the page you are already on drops
  // the `#day-2` fragment; the cursor in that day's first field is what actually lands you there.
  await expect(page).toHaveURL(/\?day=2/);
  await expect(day(page, 2).locator("h3")).toHaveText("The long Saturday");
  await expect(page.locator("details.pl-change[open]")).toHaveCount(1);
  await expect(day(page, 2).locator('input[name="title"]')).toBeFocused();

  await page.reload();
  await expect(day(page, 2).locator("h3")).toHaveText("The long Saturday");
});

test("a thing can be added to a day from the day it belongs to, and filled in without reopening it", async ({ page }) => {
  await openDay(page, 1);
  await day(page, 1).getByRole("button", { name: "Add a thing to do" }).click();

  // The blank row it adds is a question rather than an item, and the form is still open on that day.
  await day(page, 1).locator('input[name="itemLabel"]').last().fill("Sunset drive");
  await day(page, 1).locator('input[name="itemCost"]').last().fill("120");
  await day(page, 1).getByRole("button", { name: "Save this day" }).click();

  await expect(day(page, 1).locator(".pl-tl")).toContainText("Sunset drive");
  await expect(day(page, 1).locator(".pl-day-foot")).toContainText("per person");
});

test("what is changed here is the plan: the budget page moves with it", async ({ page }) => {
  const foot = day(page, 1).locator(".pl-day-foot b").first();
  const before = await foot.innerText();

  await openDay(page, 1);
  // The first block on day one is the arrival, at 100 each. Make it 500.
  await day(page, 1).locator('input[name="itemCost"]').first().fill("500");
  await day(page, 1).getByRole("button", { name: "Save this day" }).click();

  await expect(day(page, 1).locator(".pl-day-foot b").first()).not.toHaveText(before);

  await page.goto(`/e/${EVENT}/budget`);
  await expect(page.locator(".pl-page-hero h1")).not.toHaveText("R0 per person");
});

test("with JavaScript off, a day can still be changed from the itinerary", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: ORIGIN });
  const page = await context.newPage();
  await page.goto(ITINERARY);

  await openDay(page, 3);
  await day(page, 3).locator('input[name="title"]').fill("The road home");
  await day(page, 3).getByRole("button", { name: "Save this day" }).click();

  await expect(day(page, 3).locator("h3")).toHaveText("The road home");
  await context.close();
});

test("the board and the itinerary are looking at the same plan", async ({ page }) => {
  await openDay(page, 2);
  await day(page, 2).locator('input[name="itemLabel"]').first().fill("The very long walk");
  await day(page, 2).getByRole("button", { name: "Save this day" }).click();
  await expect(day(page, 2).locator(".pl-tl")).toContainText("The very long walk");

  await page.goto(BOARD);
  await expect(page.locator('[data-block="The very long walk"]')).toHaveCount(1);
});
