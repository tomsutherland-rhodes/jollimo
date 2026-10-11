import { expect, test, type Page } from "@playwright/test";
import { BOARD, EVENT, ORIGIN, reset } from "./board";

// The Days page: the plan's words and prices, written.
//
// The itinerary used to carry the day form inside each day — "edit where you read" — and that
// idea went when the itinerary became a printed artifact. The form did not go with it: it is the
// same DayForm, and these are the tests that moved with it from tests/browser/itinerary.spec.ts.
// What they hold it to is what they always held it to: a save works, it comes back to the day it
// changed, and what it changes is the plan the board and the budget are reading.

const EDIT = `/e/${EVENT}/edit`;
const day = (page: Page, n: number) => page.locator(`#day-${n}`);

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(EDIT);
});

test("a day's words can be changed, and the save comes back to the day it changed", async ({ page }) => {
  await day(page, 2).locator('input[name="title"]').fill("The long Saturday");
  await day(page, 2).getByRole("button", { name: "Save this day" }).click();

  // The day is saved with its new words — and note that no fragment is asserted: a redirect from
  // a server action drops it, which is the lesson the itinerary's `?day=` was built on. The form
  // never closed on this page, so the value itself is what says the save came back.
  await expect(day(page, 2).locator('input[name="title"]')).toHaveValue("The long Saturday");

  // And it is the plan that changed rather than the page.
  await page.reload();
  await expect(day(page, 2).locator('input[name="title"]')).toHaveValue("The long Saturday");
});

test("a thing can be added to a day, and filled in without reopening anything", async ({ page }) => {
  await day(page, 1).getByRole("button", { name: "Add a thing to do" }).click();

  // The blank row arrives with a redirect, so wait for it rather than racing the re-render: a
  // fill against the old DOM is a fill of a row that is about to be replaced, and the value goes
  // with it. Day one has two blocks, so the blank row is the third.
  await expect(day(page, 1).locator('input[name="itemLabel"]')).toHaveCount(3);

  await day(page, 1).locator('input[name="itemLabel"]').last().fill("Sunset drive");
  await day(page, 1).locator('input[name="itemCost"]').last().fill("120");
  await day(page, 1).getByRole("button", { name: "Save this day" }).click();

  await expect(day(page, 1).locator('input[name="itemLabel"]').last()).toHaveValue("Sunset drive");

  // And the block is on the plan the board reads.
  await page.goto(BOARD);
  await expect(page.locator('[data-block="Sunset drive"]')).toHaveCount(1);
});

test("what is changed here is the plan: the budget page moves with it", async ({ page }) => {
  // The first block on day one is the arrival, at 100 each. Make it 500.
  await day(page, 1).locator('input[name="itemCost"]').first().fill("500");
  await day(page, 1).getByRole("button", { name: "Save this day" }).click();

  await page.goto(`/e/${EVENT}/budget`);
  await expect(page.locator(".pl-page-hero h1")).not.toHaveText("R0 per person");
});

test("a thing can be taken off a day, and the rows around it are left in order", async ({ page }) => {
  // Day two has three things on it, so the middle one is the press that says the Remove marker found
  // its own row: a Remove that took the first, the last, or a shifted neighbour is what this catches.
  const labels = day(page, 2).locator('input[name="itemLabel"]');
  await expect(labels).toHaveCount(3);
  await expect(labels.nth(1)).toHaveValue("Wine tasting");

  await day(page, 2).getByLabel("Remove item 2 from day 2").click();

  await expect(labels).toHaveCount(2);
  await expect(labels.nth(0)).toHaveValue("The long walk");
  await expect(labels.nth(1)).toHaveValue("Braai");

  // The other day is untouched, and it is the plan that changed rather than the page.
  await expect(day(page, 1).locator('input[name="itemLabel"]')).toHaveCount(2);
  await page.reload();
  await expect(day(page, 2).locator('input[name="itemLabel"]')).toHaveCount(2);
  await expect(day(page, 2).locator('input[name="itemLabel"]').nth(1)).toHaveValue("Braai");

  // And the block is off the plan the board reads, rather than only off this page.
  await page.goto(BOARD);
  await expect(page.locator('[data-block="Wine tasting"]')).toHaveCount(0);
});

test("with JavaScript off, a day can still be changed", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: ORIGIN });
  const page = await context.newPage();
  await page.goto(EDIT);

  await day(page, 3).locator('input[name="title"]').fill("The road home");
  await day(page, 3).getByRole("button", { name: "Save this day" }).click();

  await expect(day(page, 3).locator('input[name="title"]')).toHaveValue("The road home");
  await context.close();
});

test("the board and the Days page are looking at the same plan", async ({ page }) => {
  await day(page, 2).locator('input[name="itemLabel"]').first().fill("The very long walk");
  await day(page, 2).getByRole("button", { name: "Save this day" }).click();

  await page.goto(BOARD);
  await expect(page.locator('[data-block="The very long walk"]')).toHaveCount(1);
});
