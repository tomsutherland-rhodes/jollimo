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

const openChange = (page: import("@playwright/test").Page) =>
  page.locator("details.pl-change > summary").click();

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

  await page.locator("details.pl-change > summary").click();
  await page.locator("#target").fill("4000");
  await page.getByRole("button", { name: "Save these numbers" }).click();

  await expect(page.getByText("under target")).toBeVisible();
  await context.close();
});
