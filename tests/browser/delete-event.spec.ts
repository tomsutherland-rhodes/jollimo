import { expect, test } from "@playwright/test";
import { EVENT, reset } from "./board";

// Deleting an event for good.
//
// The only action here with no way back, so the test is about both halves: the control is behind one
// deliberate press, and after the press the event is gone — from the list, and from its own address.

test("an event can be deleted for good, and its address goes with it", async ({ page }) => {
  await reset(page);

  await page.goto(`/e/${EVENT}`);
  await expect(page.getByRole("heading", { name: "A weekend away" }).first()).toBeVisible();

  // One press to open the offer, one to take it.
  await page.locator("[data-delete-event] > summary").click();
  await page.getByRole("button", { name: "Delete it for good" }).click();

  await expect(page).toHaveURL(/\/events$/, { timeout: 20_000 });
  await expect(page.getByText("A weekend away")).toHaveCount(0);

  // And the event's own address is not a page any more: it lands back on the list.
  await page.goto(`/e/${EVENT}`);
  await expect(page).toHaveURL(/\/events$/);
});

test("the offer is one press away rather than a button on the page", async ({ page }) => {
  await reset(page);
  await page.goto(`/e/${EVENT}`);

  // Closed by default: a destructive control that is always there is one somebody hits while reaching
  // for something else.
  const details = page.locator("[data-delete-event]");
  await expect(details).not.toHaveAttribute("open", /.*/);
  await expect(page.getByRole("button", { name: "Delete it for good" })).toBeHidden();

  await details.locator("summary").click();
  await expect(details).toHaveAttribute("open", /.*/);
  await expect(page.getByRole("button", { name: "Delete it for good" })).toBeVisible();
});
