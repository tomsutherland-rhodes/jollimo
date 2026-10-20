import { expect, test, type Page } from "@playwright/test";
import { BOARD, ORIGIN, blockIn, reset } from "./board";

// When a block is, as the thing you press.
//
// The board has always drawn a block in the row its slot names, and the Days page has always asked for
// a time and a slot as two separate answers — which is why a plan could hold a block at 19:00 sitting in
// the morning, with a badge pointing at the disagreement and no way to settle it from the board. Now the
// time itself is the handle: change it and the row follows, because here the time is the only question
// the person was asked.
//
// What these tests are really about is that the block MOVES — a different row of the board, and the same
// answer after a reload — rather than that a field accepted some text.

const card = (page: Page, label: string) => page.locator(`[data-block="${label}"]`);
const timeHandle = (page: Page, label: string) => card(page, label).locator(".pl-block-time > summary");

/** Set a block's time the way a person does: press the time, type in the box, save. */
async function setTime(page: Page, label: string, time: string): Promise<void> {
  await timeHandle(page, label).click();
  const field = card(page, label).locator('input[name="time"]');
  await field.fill(time);
  await card(page, label).getByRole("button", { name: "Set the time" }).click();
  await page.waitForLoadState("load");
}

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(BOARD);
});

test("the time on a card is the handle for changing it", async ({ page }) => {
  // The fixture's walk is at 09:30 on day two, so the card shows exactly that.
  await expect(timeHandle(page, "The long walk")).toHaveText("09:30");
  await timeHandle(page, "The long walk").click();
  await expect(card(page, "The long walk").locator('input[name="time"]')).toHaveValue("09:30");
  await expect(card(page, "The long walk")).toContainText("A time moves the item into that part of the day");
});

test("setting a time after naming an activity keeps the activity name", async ({ page }) => {
  const label = "Museum before lunch";
  const day = page.locator("#day-1");

  await day.locator("form[data-add-block] button").click();
  const blank = day.locator("[data-block-fields][open]");
  await blank.locator('input[name="label"]').fill(label);
  await blank.getByRole("button", { name: "Save", exact: true }).click();

  const activity = card(page, label);
  await expect(activity).toBeVisible();
  await timeHandle(page, label).click();
  // A text box rather than a clock input: the field has to be able to hold "after lunch" as well as
  // 09:30, and a time input renders anything that is not HH:MM as empty — which then posted empty and
  // erased the words on the next save of the day.
  await expect(activity.locator('input[name="time"]')).not.toHaveAttribute("type", "time");
  await activity.locator('input[name="time"]').fill("10:30");
  await activity.getByRole("button", { name: "Set the time" }).click();

  await expect(card(page, label)).toBeVisible();
  await expect(blockIn(page, 0, "morning", label)).toHaveCount(1);
});

test("setting a later time moves the block to the evening, and it stays there", async ({ page }) => {
  expect(await blockIn(page, 1, "morning", "The long walk").count()).toBe(1);

  await setTime(page, "The long walk", "19:00");

  await expect(blockIn(page, 1, "evening", "The long walk")).toHaveCount(1);
  await expect(blockIn(page, 1, "morning", "The long walk")).toHaveCount(0);
  await expect(timeHandle(page, "The long walk")).toHaveText("19:00");

  // It is the plan that changed, so a fresh load says the same thing.
  await page.reload();
  await expect(blockIn(page, 1, "evening", "The long walk")).toHaveCount(1);
});

test("an earlier time moves it the other way", async ({ page }) => {
  // Arrive is at 17:00 in the evening; say it is at nine and it belongs to the morning.
  expect(await blockIn(page, 0, "evening", "Arrive").count()).toBe(1);

  await setTime(page, "Arrive", "09:00");

  await expect(blockIn(page, 0, "morning", "Arrive")).toHaveCount(1);
  await expect(blockIn(page, 0, "evening", "Arrive")).toHaveCount(0);
});

test("a block with no time left in Anytime can be given one, and leaves", async ({ page }) => {
  // The firewood is a thing on the day with no time of its own: the first row, which is what Anytime is.
  expect(await blockIn(page, 0, "", "Firewood").count()).toBe(1);
  await expect(timeHandle(page, "Firewood")).toHaveText("Add a time");

  await setTime(page, "Firewood", "08:15");

  await expect(blockIn(page, 0, "morning", "Firewood")).toHaveCount(1);
  await expect(blockIn(page, 0, "", "Firewood")).toHaveCount(0);
});

test("clearing the time puts it back in Anytime, because no time is what Anytime means", async ({ page }) => {
  await setTime(page, "Arrive", "");

  await expect(blockIn(page, 0, "", "Arrive")).toHaveCount(1);
  await expect(timeHandle(page, "Arrive")).toHaveText("Add a time");
});

test("a time the app cannot read is kept, and the row is left where it was", async ({ page }) => {
  // "after lunch" is a real thing for a plan to say. Guessing that it means nothing would move somebody's
  // block on the strength of words the app does not understand.
  await setTime(page, "The long walk", "after lunch");

  await expect(timeHandle(page, "The long walk")).toHaveText("after lunch");
  await expect(blockIn(page, 1, "morning", "The long walk")).toHaveCount(1);
});

test("with JavaScript off, a time can still be set and the row still follows", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: ORIGIN });
  const page = await context.newPage();
  await page.goto(BOARD);

  await setTime(page, "The long walk", "14:00");

  await expect(blockIn(page, 1, "afternoon", "The long walk")).toHaveCount(1);
  await context.close();
});
