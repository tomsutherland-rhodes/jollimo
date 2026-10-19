import { expect, test } from "@playwright/test";
import { EVENT, reset } from "./board";

// The money, edited where it is read.
//
// The budget page rendered verdicts — under target, over target, a marker on every bar — for numbers
// that NOTHING in the app could set: they arrived from the template as zero and no page or action
// could change them. These are the tests for the write side of all three, and for the one thing that
// has to be true of money in this project: a figure somebody typed is counted, or it is refused out
// loud. It is never quietly dropped.

const BUDGET = `/e/${EVENT}/budget`;

// The page has two disclosures now — the numbers it is judged against, and the lines those numbers come
// from — so opening "the change form" has to say which one it means.
const openChange = (page: import("@playwright/test").Page) =>
  page.locator("details[data-money-numbers] > summary").click();

/**
 * Open every day's line editor.
 *
 * The editors are rows in the numbers table now — one disclosure under each day, closed so a printed
 * page is still the money — so a spec that wants to change a line opens the one it is about. Opening
 * all of them keeps the assertions below about the figures rather than about which day has a price.
 */
const openLines = async (page: import("@playwright/test").Page) => {
  for (const summary of await page.locator("details[data-money-lines] > summary").all()) {
    await summary.click();
  }
};

const BOARD = `/e/${EVENT}/board`;

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(BUDGET);
});

test("the page judges nothing until somebody sets a target, and judges afterwards", async ({ page }) => {
  await expect(page.getByText(/under target|over target/)).toHaveCount(0);

  await openChange(page);
  await page.locator("#target").fill("4000");
  await page.getByRole("button", { name: "Save these numbers" }).click();

  await expect(page.getByText("under target")).toBeVisible();
  await expect(page.locator(".pl-stat-grid")).toContainText("Target");

  // And it is the plan that changed: the verdict is there on the next visit.
  await page.reload();
  await expect(page.getByText("under target")).toBeVisible();
});

test("clearing the target takes the verdict away again", async ({ page }) => {
  await openChange(page);
  await page.locator("#target").fill("4000");
  await page.getByRole("button", { name: "Save these numbers" }).click();
  await expect(page.getByText("under target")).toBeVisible();

  await openChange(page);
  await page.locator("#target").fill("");
  await page.getByRole("button", { name: "Save these numbers" }).click();

  await expect(page.getByText(/under target|over target/)).toHaveCount(0);
  await expect(page.locator(".pl-stat-grid")).not.toContainText("Target");
});

test("a flight estimate typed here reaches the total, and its own line", async ({ page }) => {
  const before = await page.locator(".pl-page-hero h1").innerText();

  await openChange(page);
  await page.locator("#flights").fill("4800");
  await page.getByRole("button", { name: "Save these numbers" }).click();

  // The headline is per person, so a flight estimate of 4,800 each moves it by exactly that.
  await expect(page.locator(".pl-page-hero h1")).not.toHaveText(before);
  // And it has a line of its own in the split, which is what "counted" means on this page.
  await expect(page.locator(".pl-legend")).toContainText("Flights and getting there");
});

test("a buffer typed here is added to every day", async ({ page }) => {
  const before = await page.locator(".pl-page-hero h1").innerText();

  await openChange(page);
  await page.locator("#buffer").fill("50");
  await page.getByRole("button", { name: "Save these numbers" }).click();

  // Three days, fifty a day, on a page whose headline is per person — and the lede says where it came
  // from, in its own words. (Located by its text: the hero has two paragraphs, one of them the eyebrow.)
  await expect(page.locator(".pl-page-hero h1")).not.toHaveText(before);
  await expect(page.locator(".pl-page-hero p", { hasText: "buffer" })).toContainText("a-day buffer");
});

test("with JavaScript off, the numbers can still be set", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: "http://localhost:3210" });
  const page = await context.newPage();
  await page.goto(BUDGET);

  await page.locator("details[data-money-numbers] > summary").click();
  await page.locator("#target").fill("4000");
  await page.getByRole("button", { name: "Save these numbers" }).click();

  await expect(page.getByText("under target")).toBeVisible();
  await context.close();
});

test("a line's price can be changed here, one line at a time, and it is the plan that changes", async ({ page }) => {
  // The page where a wrong figure is noticed is the page where it should be fixable. Everything below is
  // one line: its own form, its own save, and no need to re-post the other twenty-nine numbers.
  await openLines(page);

  const line = page.locator("[data-budget-lines] form").first();
  const cost = line.locator('input[name="cost"]');
  await expect(cost).toBeVisible();
  const before = await cost.inputValue();

  await cost.fill("4321");
  await line.getByRole("button", { name: "Save", exact: true }).click();

  // Still on the money page, holding what was typed: a save lands where it was made.
  await expect(page).toHaveURL(/\/budget/);
  await openLines(page);
  await expect(page.locator('[data-budget-lines] input[name="cost"]').first()).toHaveValue("4321");
  expect(before).not.toBe("4321");

  // And it is the PLAN that changed, not a copy of it: the block's own form on The Plan holds the same
  // number. This is the claim the page's copy makes, so it is the one the test makes.
  await page.goto(BOARD);
  const seen = await page
    .locator('#day-1 input[name="cost"]')
    .evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value));
  expect(seen).toContain("4321");
});

test("a line with no price can be given one, which is how a forgotten cost gets counted", async ({ page }) => {
  await openLines(page);

  // A line whose price is empty: some block the plan holds that nobody has priced yet.
  const empty = page.locator('[data-budget-lines] input[name="cost"][value=""]').first();
  const hasEmpty = (await empty.count()) > 0;
  test.skip(!hasEmpty, "the fixture has every line priced");

  await empty.fill("99");
  await empty.locator("xpath=ancestor::form").getByRole("button", { name: "Save", exact: true }).click();

  await openLines(page);
  await expect(page.locator('[data-budget-lines] input[name="cost"][value="99"]')).toHaveCount(1);
});
