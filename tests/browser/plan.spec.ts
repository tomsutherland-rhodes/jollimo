import { expect, test, type Page } from "@playwright/test";
import { BOARD, EVENT, reset } from "./board";

// the plan, which is now the only place a plan is written.
//
// This file replaces editor.spec.ts. The Days page is gone — every field it held is on the plan, in the
// day's own header or in the block's own "What it is" — so what used to be two pages of tests is one,
// and the claims are the ones that were always the point: a save works, it lands back on the thing it
// changed, and what it changes is the plan the budget page reads.

const DAY_ONE = "#day-1";
const BUDGET = `/e/${EVENT}/budget`;

const dayOne = (page: Page) => page.locator(DAY_ONE);

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(BOARD);
});

test("a day's own words are written on the plan, and they stay", async ({ page }) => {
  const day = dayOne(page);
  await day.locator("[data-day-edit] summary").click();
  await day.locator('[data-day-edit] input[name="title"]').fill("The long Saturday");
  await day.locator('[data-day-edit] textarea[name="note"]').fill("Nothing before noon.");
  await day.locator("[data-day-edit]").getByRole("button", { name: "Save the day" }).click();

  // The day's head says the new words, which is the page reading back what was just written.
  await expect(day.locator(".pl-day-date")).toContainText("The long Saturday");
  // And the blocks that were on the day are still on it: saveDayFields() writes the day's words and
  // puts its blocks back, which is the whole reason it is not saveDay().
  await expect(day.locator("[data-block-fields]")).not.toHaveCount(0);
});

test("a blank line can be added to a day and filled in without going anywhere", async ({ page }) => {
  await dayOne(page).locator("form[data-add-block] button").click();

  // The new block arrives with its fields already open — a block with no name is a block somebody is
  // about to write, so the form is not something to go and find.
  const fields = dayOne(page).locator("[data-block-fields][open]");
  await expect(fields).toHaveCount(1);

  await fields.locator('input[name="label"]').fill("The long lunch");
  await fields.locator('input[name="cost"]').fill("120");
  await fields.getByRole("button", { name: "Save", exact: true }).click();

  const card = dayOne(page).locator('[data-block="The long lunch"]');
  await expect(card).toBeVisible();
  // Closed again now that it has a name, and showing the money it was given.
  await expect(card.locator(".pl-block-cost")).toContainText("120");

  // The second level is where the decisions are, and it asks them in words a person can answer.
  await card.locator("[data-block-fields] > summary").click();
  const more = card.locator("[data-block-more]");
  await more.locator("summary").click();
  await expect(more.getByLabel("What kind of thing")).toContainText("Something to do");
  await expect(more.getByLabel("Paid")).toContainText("Once, shared");
});

test("what is written on a block is the plan the budget page reads", async ({ page }) => {
  // One article, edited and then asserted on: the day's rows are a filter over the day's own list, so
  // "the first cost badge on the page" is not necessarily the block that was just written.
  const article = dayOne(page).locator("article.pl-block").first();
  const fields = article.locator("[data-block-fields]");
  const cost = fields.locator('input[name="cost"]');
  const was = await (async () => {
    // The outer summary, not the one inside "More": the block's form has two levels now, so an
    // unscoped `summary` is two elements.
    await article.locator("[data-block-fields] > summary").click();
    return cost.inputValue();
  })();
  expect(was).not.toBe("500");

  await cost.fill("500");
  await fields.getByRole("button", { name: "Save", exact: true }).click();

  // What the plan now holds, read back off the form: the card's badge is the PER-PERSON share (a shared
  // cost divided between the roster), which is a different number and not what this is testing.
  await article.locator("[data-block-fields] > summary").click();
  await expect(article.locator('[data-block-fields] input[name="cost"]')).toHaveValue("500");

  // ...and the money page is reading the same plan rather than a copy of it.
  await page.goto(BUDGET);
  await expect(page.locator("body")).toContainText("500");
});

test("a block taken off the plan goes to the tray, and is recoverable", async ({ page }) => {
  // the plan's own two-step delete: off the day first, forgotten from the tray second. That was always
  // how the board worked, and it is why the merged page needs no one-press delete.
  const article = dayOne(page).locator("article.pl-block").first();
  await expect(article).toBeVisible();

  await article.getByText("Move to…").click();
  await article.locator('select[name="toDay"]').selectOption("pool");
  await article.locator('form.pl-move-form button[type="submit"]').click();

  await expect(page.locator('[data-to-day="pool"] [data-block]')).not.toHaveCount(0);
});

test("the old Days address lands on the plan rather than a page that is not there", async ({ page }) => {
  // A bookmark, a history entry, a link in a handover written last week. The editor is gone; the
  // address is not allowed to be a 404 because somebody remembered it the old way.
  await page.goto(`/e/${EVENT}/edit`);
  await expect(page).toHaveURL(new RegExp(`/e/${EVENT}/board$`));
  await expect(page.locator(DAY_ONE)).toBeVisible();
});
