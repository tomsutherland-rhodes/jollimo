import { expect, test, type Page } from "@playwright/test";
import { BOARD, ORIGIN, blockIn, reset } from "./board";

// When a block is, as the thing you pick.
//
// The board has always drawn a block in the row its slot names, and the Days page has always asked for a
// time and a slot as two separate answers — which is why a plan could hold a block at 19:00 sitting in the
// morning, with a badge pointing at the disagreement and no way to settle it from the board. Now the time
// itself is the handle: change it and the row follows, because here the time is the only question the
// person was asked.
//
// THE CONTROL IS ONE LIST. It has been a typed box (a colon behind a shift key on a phone) and a 12-hour
// dial (three controls doing what one should). A native select with the times in it is the simplest thing
// that works everywhere, and the platform draws the wheel or the dropdown.
//
// What these tests are about is that the block MOVES — a different row of the board, and the same answer
// after a reload — rather than that a control accepted something.

const card = (page: Page, label: string) => page.locator(`[data-block="${label}"]`);
const timeHandle = (page: Page, label: string) => card(page, label).locator(".pl-block-time > summary");

/** Set a block's time the way a person does: open the time, choose from the list, press Set the time. */
async function pickTime(page: Page, label: string, time: string): Promise<void> {
  await timeHandle(page, label).click();
  await card(page, label).locator('select[name="time"]').selectOption(time);
  await card(page, label).getByRole("button", { name: "Set the time" }).click();
  await page.waitForLoadState("load");
}

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(BOARD);
});

test("the time on a card is the handle for changing it, and it opens on its own value", async ({ page }) => {
  // The fixture's walk is at 09:30 on day two, so the card shows exactly that and the list agrees.
  await expect(timeHandle(page, "The long walk")).toHaveText("09:30");
  await timeHandle(page, "The long walk").click();

  const select = card(page, "The long walk").locator('select[name="time"]');
  await expect(select).toHaveValue("09:30");
  // Anytime first — "no time" is the commonest answer — then every half hour from six.
  const options = await select.locator("option").allInnerTexts();
  expect(options[0]).toBe("Anytime");
  expect(options.slice(1, 4)).toEqual(["06:00", "06:30", "07:00"]);
  await expect(card(page, "The long walk")).toContainText("A time puts it in that part of the day");
});

test("setting a time after naming an activity keeps the activity name", async ({ page }) => {
  const label = "Museum before lunch";
  const day = page.locator("#day-1");

  await day.locator("form[data-add-block] button").click();
  const blank = day.locator("[data-block-fields][open]");
  await blank.locator('input[name="label"]').fill(label);
  await blank.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForLoadState("load");

  await expect(card(page, label)).toBeVisible();
  await pickTime(page, label, "10:30");

  // The name survived the time being set — the two used to be one form, and saving one lost the other.
  await expect(timeHandle(page, label)).toHaveText("10:30");
  await expect(card(page, label).locator(".pl-block-title")).toContainText(label);
});

test("setting a later time moves the block to the evening, and it stays there", async ({ page }) => {
  await pickTime(page, "The long walk", "19:00");

  await expect(blockIn(page, 1, "evening", "The long walk")).toHaveCount(1);
  await page.reload();
  await expect(blockIn(page, 1, "evening", "The long walk")).toHaveCount(1);
});

test("an earlier time moves it the other way", async ({ page }) => {
  // The wine tasting is at 14:00 in the afternoon; 09:00 is the morning of the same day.
  await pickTime(page, "Wine tasting", "09:00");

  await expect(blockIn(page, 1, "morning", "Wine tasting")).toHaveCount(1);
  await expect(timeHandle(page, "Wine tasting")).toHaveText("09:00");
});

test("a block with no time left in Anytime can be given one, and leaves", async ({ page }) => {
  await expect(blockIn(page, 0, "", "Firewood")).toHaveCount(1);

  await pickTime(page, "Firewood", "08:30");

  await expect(blockIn(page, 0, "morning", "Firewood")).toHaveCount(1);
  await expect(blockIn(page, 0, "", "Firewood")).toHaveCount(0);
});

test("Anytime is the top of the list, and choosing it clears the time", async ({ page }) => {
  await pickTime(page, "Arrive", "");

  await expect(timeHandle(page, "Arrive")).toHaveText("Add a time");
  await expect(blockIn(page, 0, "", "Arrive")).toHaveCount(1);
});

test("with JavaScript off, a time can still be picked and the row still follows", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: ORIGIN });
  const page = await context.newPage();
  await page.goto(BOARD);

  // A native select and a submit button: the one interaction here that is genuinely the platform's, which
  // is the whole reason the picker is a list rather than anything drawn.
  await timeHandle(page, "The long walk").click();
  await card(page, "The long walk").locator('select[name="time"]').selectOption("16:00");
  await card(page, "The long walk").getByRole("button", { name: "Set the time" }).click();

  await expect(blockIn(page, 1, "afternoon", "The long walk")).toHaveCount(1);
  await context.close();
});

test("the value in hand is always one of the choices, so opening the list cannot change it", async ({ page }) => {
  // The list offers half hours. A plan holding something else must still find it in the list, or pressing
  // Set the time without touching anything would rewrite the block into a time nobody chose.
  await pickTime(page, "The long walk", "14:30");
  await expect(timeHandle(page, "The long walk")).toHaveText("14:30");

  await timeHandle(page, "The long walk").click();
  const values = await card(page, "The long walk").locator('select[name="time"] option').evaluateAll((els) =>
    els.map((el) => (el as HTMLOptionElement).value),
  );
  expect(values).toContain("14:30");
});
