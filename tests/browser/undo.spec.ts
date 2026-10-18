import { expect, test } from "@playwright/test";
import { BOARD, blockIn, dragBlock, reset } from "./board";

// Undo, driven the way a person drives it.
//
// The claim this file exists for is the one PRODUCT.md makes in its list of what the rules mean in
// practice: every action has a way back, and a tool that punishes a misfire is a tool people use
// timidly. So: a block moved on the plan, one press to put it back where it was, and a second press
// to put the move back — because the undo is a swap rather than a stack, and the redo is that same
// press rather than a second control.
//
// Every wait here is for the OUTCOME (an assertion that retries), never for a load state: the press
// is answered with a redirect, and `load` belongs to the page being left.

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(BOARD);
});

test("a moved block comes back with one press, and moves again with a second", async ({ page }) => {
  const undo = page.getByRole("button", { name: "Undo the last change" });
  // A plan nobody has changed has nothing to put back, and says so by not offering it.
  await expect(undo).toHaveCount(0);

  await dragBlock(page, "Wine tasting", 2, "morning");
  await expect(blockIn(page, 2, "morning", "Wine tasting")).toHaveCount(1);
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toHaveCount(0);

  // The move is the last change, so now there is one press back.
  await expect(undo).toBeVisible();
  await undo.click();

  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toHaveCount(1);
  await expect(blockIn(page, 2, "morning", "Wine tasting")).toHaveCount(0);

  // The second press is the same press: what the undo replaced is what it now puts back.
  await expect(undo).toBeVisible();
  await undo.click();

  await expect(blockIn(page, 2, "morning", "Wine tasting")).toHaveCount(1);
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toHaveCount(0);
});

test("an event somebody has just made offers nothing to undo", async ({ page }) => {
  // The fixture always has a plan on it, so the only way to meet a brand new event is to make one the
  // way a person makes one. Nothing has been written to its plan, so there is no way back to offer.
  const wiped = await page.request.post("/api/dev/reset?empty=1");
  expect(wiped.ok()).toBe(true);

  await page.goto("/start");
  await page.getByLabel("Name", { exact: true }).fill("A weekend away");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}$/);

  const id = new URL(page.url()).pathname.split("/").pop();
  await page.goto(`/e/${id}/board`);
  await expect(page.getByRole("heading", { name: "Plan", exact: true })).toBeVisible();

  // The card the button lives in is there, so what is missing is the button and not the card.
  await expect(page.getByRole("link", { name: "Open the itinerary" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo the last change" })).toHaveCount(0);
});
