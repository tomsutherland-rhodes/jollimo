import { expect, test } from "@playwright/test";
import { EVENT, reset } from "./board";

// The headline number.
//
// "Per person" is the group total divided by the party, and that is the first figure anybody reads. On
// an uneven trip it belongs to nobody: too small for the person paying it, too big for the person in
// nothing. The fixture is uneven on purpose — the wine tasting is for two of the four — so this is the
// case the review was written about.

test("the headline says the range when the party is not paying the same", async ({ page }) => {
  await reset(page);
  await page.goto(`/e/${EVENT}`);

  const card = page.locator(".pl-stat", { hasText: "Per person" });
  await expect(card).toContainText(/R[\d,]+–R[\d,]+/);
  await expect(card).toContainText("not the same for all");

  // The group total is unchanged: it was never an average.
  await expect(page.locator(".pl-stat", { hasText: "Group total" })).toContainText(/R[\d,]+/);
});

test("a party paying the same sees one figure, not a range around one number", async ({ page }) => {
  await reset(page);

  // A brand-new event on a plan nobody has costed: every share is zero, so every share is the same.
  await page.goto("/start");
  await page.locator("#name").fill("Everybody the same");
  await page.locator("#date").fill("2026-11-14");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });

  const card = page.locator(".pl-stat", { hasText: "Per person" });
  await expect(card).not.toContainText("–");
  await expect(card).toContainText("all in");
});
