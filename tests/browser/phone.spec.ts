import { expect, test, type Page } from "@playwright/test";
import { BOARD, reset } from "./board";

// The tool on the device real people hold.
//
// The board was a row of 290px columns with a horizontal scroll. On a phone that shows one column and a
// sliver of the next, which is a planning surface for people who plan on laptops — and planning is what
// the product IS (see PRODUCT.md). Below 900px the columns stack: the tray, then each day as a
// full-width card with its parts labelled inside it.

/** Where each column sits on screen, rounded to whole pixels. */
async function columns(page: Page) {
  return page.locator(".pl-board-col").evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width) };
    }),
  );
}

test("on a phone the board stacks, and every day is a card you can read", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await reset(page);
  await page.goto(BOARD);

  const cols = await columns(page);
  expect(cols.length).toBeGreaterThan(1);

  // Stacked: same left edge, in order down the page, and never wider than the window.
  for (const col of cols) {
    expect(col.x).toBe(cols[0].x);
    expect(col.width).toBeLessThanOrEqual(390);
  }
  for (let i = 1; i < cols.length; i++) {
    expect(cols[i].y).toBeGreaterThan(cols[i - 1].y);
  }

  // The parts of a day are still labelled inside the stack, so the row a block is in is legible.
  await expect(page.locator(".pl-row-head").first()).toBeVisible();
  await expect(page.locator('[data-block="The long walk"]')).toBeVisible();
});

test("a phone can still work the plan: the menu moves a block, and it stays moved", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await reset(page);
  await page.goto(BOARD);

  // The whole reason the layout matters: the tool has to be usable, not merely readable. The menu on
  // the card is the path that works on any device, with or without a drag.
  const card = page.locator('[data-block="The long walk"]');
  // The card is a summary; its controls are in the panel the title opens — a link, so this is the same
  // path on a phone as on a desktop and with the scripts off.
  await card.locator(".pl-block-title").click();
  const panel = page.locator(".pl-block-sheet:target");
  await expect(panel).toBeVisible();
  await panel.locator("summary", { hasText: "Move to" }).click();
  await panel.locator('select[name="toSlot"]').selectOption("evening");
  await panel.getByRole("button", { name: "Move", exact: true }).click();

  // Wait for the OUTCOME rather than for a load event: that event belongs to the page being left, so
  // reading the row straight after it is a race the test loses on a fast machine.
  const moved = page.locator('[data-block="The long walk"]');
  await expect
    .poll(async () => moved.evaluate((node) => node.closest("[data-to-slot]")?.getAttribute("data-to-slot")))
    .toBe("evening");
});

test("on a wide screen the matrix is still a matrix", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1200 });
  await reset(page);
  await page.goto(BOARD);

  const cols = await columns(page);
  expect(cols.length).toBeGreaterThan(1);
  // Side by side: the second column starts to the right of the first, not below it.
  expect(cols[1].x).toBeGreaterThan(cols[0].x);
  expect(cols[1].y).toBe(cols[0].y);
});
