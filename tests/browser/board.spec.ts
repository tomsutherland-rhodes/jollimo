import { expect, test, type Page } from "@playwright/test";

// The board, driven the way a person drives it.
//
// Three claims that only a browser can settle, and each of them is one this project has had to make
// without evidence before now:
//
//   1. the drag moves a block, and the move survives a reload
//   2. the menu on a card moves a block WITH JAVASCRIPT TURNED OFF — the whole no-JavaScript story
//   3. a block taken off the plan stops being counted, in the figure at the top of the page
//
// The app is the in-memory fixture: one weekend away, three days, four people, one idea in the tray.

const EVENT = "22222222-2222-4222-8222-222222222222";
const BOARD = `/e/${EVENT}/board`;
/** The same origin playwright.config.ts serves from. A manual context has to be told it. */
const ORIGIN = "http://localhost:3210";

/** A row of the board: a day and one of its parts, or the tray. */
const row = (page: Page, day: number | "pool", slot = "") =>
  page.locator(`[data-to-day="${day}"][data-to-slot="${slot}"]`).first();

const blockIn = (page: Page, day: number | "pool", slot: string, label: string) =>
  row(page, day, slot).locator(`[data-block="${label}"]`);

/** The per-person figure out of the hero, which is the page's own headline claim. */
async function perPerson(page: Page): Promise<string> {
  const lede = await page.locator(".pl-page-hero p", { hasText: "each so far" }).innerText();
  const found = /([^\s]+) each so far/.exec(lede);
  if (!found) throw new Error(`no figure in "${lede}"`);
  return found[1];
}

/**
 * Drag a block by its grip onto a row, the way a hand does it: press, move in steps, let go.
 *
 * The steps matter. The mouse sensor starts a drag once the pointer has moved six pixels, and the
 * board decides what it is over from where the pointer is — so a single jump from one place to
 * another is not the same gesture as a drag across.
 */
async function dragBlock(page: Page, label: string, day: number | "pool", slot = "") {
  const handle = page.getByLabel(`Move ${label}`);
  await handle.scrollIntoViewIfNeeded();
  const target = row(page, day, slot);
  await target.scrollIntoViewIfNeeded();

  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error(`could not measure ${label}, or where it was going`);

  const startX = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  const endX = to.x + to.width / 2;
  const endY = to.y + to.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(startX + ((endX - startX) * step) / 12, startY + ((endY - startY) * step) / 12);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

test.beforeEach(async ({ request, page }) => {
  // One process holds the store, so one test's move is the next test's starting position unless it is
  // put back. The route only exists while the store is the in-memory one.
  const reset = await request.post("/api/dev/reset");
  expect(reset.ok()).toBe(true);
  await page.goto(BOARD);
});

test("the board opens on a plan, signed in, with the blocks where the fixture put them", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Blocks" })).toBeVisible();
  await expect(blockIn(page, 1, "morning", "The long walk")).toHaveCount(1);
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toHaveCount(1);
  await expect(blockIn(page, "pool", "", "A swim")).toHaveCount(1);
  // The tray says what it is holding, and that nothing in it is counted. The words are on the column
  // rather than on the drop target inside it.
  await expect(page.locator(".pl-board-col.is-tray")).toContainText("counted in nothing");
  await expect(blockIn(page, "pool", "", "A swim")).toContainText("not counted");
});

test("a block scoped to two of the four says so on its card", async ({ page }) => {
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("2 of 4");
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toContainText("shared");
});

test("dragging a block to another day moves it, and the move survives a reload", async ({ page }) => {
  await dragBlock(page, "Wine tasting", 2, "morning");

  // In its new row, and gone from the old one.
  await expect(blockIn(page, 2, "morning", "Wine tasting")).toHaveCount(1);
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toHaveCount(0);

  // And it is the plan that changed rather than the page: this is the round trip through the store.
  await page.reload();
  await expect(blockIn(page, 2, "morning", "Wine tasting")).toHaveCount(1);
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toHaveCount(0);
});

test("dragging a priced block into the tray takes its money out of the total", async ({ page }) => {
  const before = await perPerson(page);
  await dragBlock(page, "Braai", "pool");

  await expect(blockIn(page, "pool", "", "Braai")).toHaveCount(1);
  await expect(blockIn(page, "pool", "", "Braai")).toContainText("not counted");

  const after = await perPerson(page);
  expect(after).not.toBe(before);

  // Putting it back puts the money back, which is the other half of the claim.
  await dragBlock(page, "Braai", 1, "evening");
  await expect(blockIn(page, 1, "evening", "Braai")).toHaveCount(1);
  expect(await perPerson(page)).toBe(before);
});

test("the keyboard picks a block up, and escape puts it back where it was", async ({ page }) => {
  // dnd-kit's own live region, which is what a screen reader reads: the id is its convention, and the
  // text is ours — the announcements passed to DndContext.
  const announced = page.locator('[id^="DndLiveRegion"]');

  const grip = page.getByLabel("Move Lunch on the road");
  await grip.focus();
  await page.keyboard.press("Space");

  // Somebody using a keyboard is told what they have hold of, or where it is now.
  await expect(announced).toHaveText(/Picked up|Over /);

  await page.keyboard.press("Escape");
  await expect(announced).toHaveText(/Put back/);
  await expect(blockIn(page, 2, "afternoon", "Lunch on the road")).toHaveCount(1);
});

test("the keyboard can move a block with the arrow keys", async ({ page }) => {
  const grip = page.getByLabel("Move Pack up");
  await grip.focus();
  await page.keyboard.press("Space");

  // The default keyboard sensor walks in pixels, so this is a walk rather than a jump: far enough
  // down to leave the row it is in.
  for (let press = 0; press < 24; press++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");

  await expect(blockIn(page, 2, "morning", "Pack up")).toHaveCount(0);
  await expect(page.locator('[data-block="Pack up"]')).toHaveCount(1);
});

test("with JavaScript off, the menu on a card still moves the block", async ({ browser, request }) => {
  // The claim the whole board rests on: every move is a form, so a browser with no scripts gets the
  // same plan. This is also the WCAG 2.5.7 path — a pointer that cannot drag, and a keyboard.
  await request.post("/api/dev/reset");

  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: ORIGIN,
    viewport: { width: 1600, height: 1000 },
  });
  const page = await context.newPage();
  await page.goto(BOARD);

  const card = page.locator('[data-block="Pack up"]');
  await expect(card).toHaveCount(1);
  // No grip without scripts: it is in the markup, and hidden until the client has mounted, so nothing
  // is offered that would do nothing.
  await expect(page.getByLabel("Move Pack up")).toBeHidden();

  await card.locator("summary").click();
  await card.locator('select[name="toDay"]').selectOption("0");
  await card.locator('select[name="toSlot"]').selectOption("evening");
  await card.getByRole("button", { name: "Move", exact: true }).click();

  await expect(blockIn(page, 0, "evening", "Pack up")).toHaveCount(1);
  await expect(blockIn(page, 2, "morning", "Pack up")).toHaveCount(0);

  await context.close();
});

test("a move that cannot be made says so, rather than doing nothing quietly", async ({ page }) => {
  // The board's own words for a plan that changed underneath it. Sending the page to the error is how
  // the form path reports it; the gesture reads the same words out of the action's answer. (The filter
  // is for Next's own route announcer, which is the other thing on the page with role="alert".)
  await page.goto(`${BOARD}?err=no-block`);
  await expect(page.getByRole("alert").filter({ hasText: "nothing was moved" })).toBeVisible();
});
