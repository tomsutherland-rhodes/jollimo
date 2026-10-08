import { expect, test } from "@playwright/test";
import { BOARD, blockIn, dragNameOnto, perPerson, reset } from "./board";

// Who is on a block, in a browser.
//
// The lego half of the idea, and the reason it is one field: not everybody does every activity, so a
// block names the people it is for and the money follows them. Two ways to say it — a form on the card
// that works with no scripts, and a name dragged onto it — and both go through the same action.

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(BOARD);
});

test("a name dragged onto a block puts them on it", async ({ page }) => {
  // The wine tasting is the two of them to start with, which is what makes it worth watching.
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("2 of 4");

  await dragNameOnto(page, "Dev", "Wine tasting");

  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("3 of 4");
  // And it is the plan that changed rather than the page.
  await page.reload();
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("3 of 4");
});

test("the figure at the top does not move: widening a shared cost changes who owes it, not what it costs", async ({ page }) => {
  const before = await perPerson(page);

  await dragNameOnto(page, "Dev", "Wine tasting");
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("3 of 4");

  // The block is 300 however many of them are on it, and the page's headline is the group's spend
  // divided by the party — so it is the same number, owed differently.
  expect(await perPerson(page)).toBe(before);
});

test("a name dropped on a block that is already everybody is refused, and says why", async ({ page }) => {
  // "Everybody plus one" is not something a plan can say, so it is refused rather than quietly turning
  // a whole-group braai into a two-person one.
  const braai = blockIn(page, 1, "evening", "Braai");
  await expect(braai).not.toContainText("of 4");

  await dragNameOnto(page, "Dev", "Braai");

  await expect(page.locator(".pl-board-status")).toContainText("Everybody is already on that one");
  await page.reload();
  await expect(blockIn(page, 1, "evening", "Braai")).not.toContainText("of 4");
});

test("the card's own form does the same thing without a drag, and can take somebody off", async ({ page }) => {
  const card = blockIn(page, 1, "afternoon", "Wine tasting");
  await card.locator("summary", { hasText: "Who" }).click();

  // Sage and Tom are ticked because they are the two on it.
  const boxes = card.locator('input[name="whoId"]');
  await expect(boxes).toHaveCount(4);
  await expect(card.locator('input[value="p1"]')).toBeChecked();
  await expect(card.locator('input[value="p3"]')).not.toBeChecked();

  await card.locator('input[value="p3"]').check();
  await card.getByRole("button", { name: "Save who is in" }).click();
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("3 of 4");

  // And off again, which a drag cannot do: a drag adds, a form decides.
  const again = blockIn(page, 1, "afternoon", "Wine tasting");
  await again.locator("summary", { hasText: "Who" }).click();
  await again.locator('input[value="p1"]').uncheck();
  await again.getByRole("button", { name: "Save who is in" }).click();
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("2 of 4");
});
