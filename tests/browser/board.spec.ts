import { expect, test } from "@playwright/test";
import { BOARD, ORIGIN, blockIn, dragBlock, leftover, openTile, perPerson, reset } from "./board";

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

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(BOARD);
});

test("the board opens on a plan, signed in, with the blocks where the fixture put them", async ({ page }) => {
  // Exact, because the page asks "Is this the plan?" further down, and a name that matches two
  // headings matches neither.
  await expect(page.getByRole("heading", { name: "Plan", exact: true })).toBeVisible();
  await expect(blockIn(page, 1, "morning", "The long walk")).toHaveCount(1);
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toHaveCount(1);
  await expect(leftover(page, "A swim")).toHaveCount(1);
  // THE TRAY IS GONE, and the one idea the fixture still holds from it is listed as a leftover — on no
  // day, so in nobody's total, and the card says so.
  await expect(page.locator("[data-not-on-a-day]")).toContainText("counted in nothing");
  await expect(leftover(page, "A swim")).toContainText("not counted");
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

test("taking a priced block off the plan takes its money out of the total, and undo puts both back", async ({ page }) => {
  // OFF THE PLAN IS A REMOVAL NOW, not a move to a tray. The money leaving the total is the same fact:
  // a block that is not on a day is in no total. The way back is the plan's own undo, which is what the
  // two-step delete was standing in for.
  const before = await perPerson(page);

  // The card's face is a summary; the controls are in the panel the title opens.
  await openTile(page, "Braai");
  const panel = page.locator(".pl-block-sheet:target");
  // Off the plan is the move menu's last option, not a control of its own.
  await panel.getByText("Move to…").click();
  await panel.getByRole("button", { name: "Take it off the plan" }).click();

  await expect(blockIn(page, 1, "evening", "Braai")).toHaveCount(0);
  expect(await perPerson(page)).not.toBe(before);

  await page.getByRole("button", { name: "Undo the last change" }).click();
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
  const announced = page.locator('[id^="DndLiveRegion"]');
  const grip = page.getByLabel("Move Pack up");
  await grip.focus();
  await page.keyboard.press("Space");

  // The default keyboard sensor walks in pixels rather than by rows, so WHICH row it lands on is
  // geometry and timing and not worth asserting — the menu on the card is the keyboard path that aims
  // properly. What is asserted is that a keyboard can complete a move at all: it found a target, and
  // the block is still on the plan exactly once.
  for (let press = 0; press < 24; press++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");

  await expect(announced).toHaveText(/Dropped on/);
  await expect(page.locator('[data-block="Pack up"]')).toHaveCount(1);
  await expect(page.locator(".pl-board-status")).toHaveText("");
});

test("with JavaScript off, the menu on a card still moves the block", async ({ browser }) => {
  // The claim the whole board rests on: every move is a form, so a browser with no scripts gets the
  // same plan. This is also the WCAG 2.5.7 path — a pointer that cannot drag, and a keyboard.
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: ORIGIN,
    viewport: { width: 1600, height: 1200 },
  });
  const noScripts = await context.newPage();
  await noScripts.goto(BOARD);

  const card = noScripts.locator('[data-block="Pack up"]');
  await expect(card).toHaveCount(1);
  // No grip without scripts: it is in the markup, and hidden until the client has mounted, so nothing
  // is offered that would do nothing.
  await expect(noScripts.getByLabel("Move Pack up")).toBeHidden();

  // The menu by its name rather than by being the first disclosure on the card: the card has two now —
  // the time at the top and this one below — and a test that depended on their order would break every
  // time the card gained something.
  // With the scripts off the title is still a link: pressing it opens the panel by navigation, and the
  // panel's own disclosures are plain details elements.
  await card.locator(".pl-block-title").click();
  const panel = noScripts.locator(".pl-block-sheet:target");
  await expect(panel).toBeVisible();
  await panel.locator("summary", { hasText: "Move to" }).click();
  await panel.locator('select[name="toDay"]').selectOption("0");
  await panel.locator('select[name="toSlot"]').selectOption("evening");
  await panel.getByRole("button", { name: "Move", exact: true }).click();

  await expect(blockIn(noScripts, 0, "evening", "Pack up")).toHaveCount(1);
  await expect(blockIn(noScripts, 2, "morning", "Pack up")).toHaveCount(0);

  await context.close();
});

test("a move that cannot be made says so, rather than doing nothing quietly", async ({ page }) => {
  // The board's own words for a plan that changed underneath it. Sending the page to the error is how
  // the form path reports it; the gesture reads the same words out of the action's answer. (The filter
  // is for Next's own route announcer, which is the other thing on the page with role="alert".)
  await page.goto(`${BOARD}?err=no-block`);
  await expect(page.getByRole("alert").filter({ hasText: "nothing was moved" })).toBeVisible();
});
