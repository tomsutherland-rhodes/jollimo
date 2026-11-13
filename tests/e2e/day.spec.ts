import { expect, test } from "@playwright/test";

// THE DAY SURFACE: the part that has regressed most, because it is the most interactive.

async function openDay(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /look around the demo/i }).click();
  await page.goto("/e/mums");
  await page.getByRole("tab", { name: /^day$/i }).click();
  await expect(page.locator(".day-grid")).toBeVisible();
}

test.describe("the day", () => {
  test("opens on the plan's own day, scrolled to its content", async ({ page }) => {
    await openDay(page);
    await expect(page.locator(".day-title")).toContainText(/november/i);
    const scrolled = await page.locator(".day-grid").evaluate((el) => el.scrollTop);
    expect(scrolled).toBeGreaterThan(0);
  });

  test("one way to add, and it adds", async ({ page }) => {
    await openDay(page);
    // exactly one add control, plus the "with details" secondary — the three competing ones are gone
    await expect(page.locator(".day-quick")).toHaveCount(1);
    await expect(page.getByText(/put it in/i)).toHaveCount(0);

    const quick = page.locator(".day-quick input.input");
    await quick.fill("9-10 Test breakfast");
    await quick.press("Enter");
    await expect(page.locator(".day-task", { hasText: "Test breakfast" })).toHaveCount(1);
  });

  test("a block can be dragged, and keeps the movement", async ({ page }) => {
    await openDay(page);
    const block = page.locator(".day-task", { hasText: "Breakfast together" }).first();
    await block.scrollIntoViewIfNeeded();
    const before = await block.locator(".day-task-time").innerText();
    const box = (await block.boundingBox())!;

    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 10 + 62, { steps: 8 });
    await page.mouse.up();

    await expect(block.locator(".day-task-time")).not.toHaveText(before);
  });

  test("the bottom edge changes a block's length", async ({ page }) => {
    await openDay(page);
    const block = page.locator(".day-task", { hasText: "Breakfast together" }).first();
    await block.scrollIntoViewIfNeeded();
    const strip = block.locator(".day-task-resize");
    const stripBox = (await strip.boundingBox())!;
    const before = await block.locator(".day-task-time").innerText();

    await page.mouse.move(stripBox.x + stripBox.width / 2, stripBox.y + stripBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(stripBox.x + stripBox.width / 2, stripBox.y + stripBox.height / 2 + 62, { steps: 8 });
    await page.mouse.up();

    await expect(block.locator(".day-task-time")).not.toHaveText(before);
  });

  test("arrow keys change the day", async ({ page }) => {
    await openDay(page);
    const before = await page.locator(".day-title").innerText();
    const grid = page.locator(".day-grid");
    await grid.focus();
    // wait for the focus to actually land, or the keypress goes to the document
    await expect(grid).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".day-title")).not.toHaveText(before);
  });

  test("the zoom reaches three days and a week", async ({ page }) => {
    await openDay(page);
    await page.getByRole("button", { name: /^3 days$/i }).click();
    await expect(page.locator(".week-column")).toHaveCount(3);
    await page.getByRole("button", { name: /^week$/i }).click();
    await expect(page.locator(".week-column")).toHaveCount(7);
    // a column opens its day
    await page.locator(".week-column").first().click();
    await expect(page.locator(".day-grid")).toBeVisible();
  });

  test("live mode is a screen somebody could hold", async ({ page }) => {
    await openDay(page);
    await page.getByRole("button", { name: /^live$/i }).click();
    const live = page.locator(".live");
    await expect(live).toBeVisible();
    await expect(live).toContainText(/happening now|nothing on right now/i);
    await expect(page.getByRole("button", { name: /running 15 minutes late/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(live).toHaveCount(0);
  });
});

test.describe("getting anywhere", () => {
  test("the command palette opens, filters and moves", async ({ page }) => {
    await openDay(page);
    await page.keyboard.press("Control+k");
    const palette = page.locator(".palette");
    await expect(palette).toBeVisible();
    await page.keyboard.type("people");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("tab", { name: /^people$/i })).toHaveAttribute("aria-selected", "true");
  });

  test("the skip link is the first tab stop", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /look around the demo/i }).click();
    await page.waitForTimeout(800);
    // a fresh document, so the first Tab is the first tab stop and not wherever focus was left
    await page.reload();
    await page.waitForTimeout(1500);
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toContainText(/skip to content/i);
  });
});
