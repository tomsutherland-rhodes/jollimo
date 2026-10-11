import { expect, test, type Page } from "@playwright/test";
import { BOARD, blockIn, row } from "./board";

// A finger on the board.
//
// The path with the most ways to be quietly wrong, and the one this board is most likely to meet: a
// phone, in a car park, with a page taller and wider than the screen. dnd-kit's touch sensor is
// configured to hold still for 220ms before a drag starts, with six pixels of tolerance — so that a
// finger that means "scroll" scrolls, and a finger that means "pick this up" picks it up.
//
// Playwright has no drag-and-hold API for touch, so the events go through CDP directly, which is the
// only way to hold a contact still for a fifth of a second and then move it.

type Cdp = Awaited<ReturnType<Awaited<ReturnType<Page["context"]>["newCDPSession"]>>>;

/** A finger at a point, and the same finger lifted. Touch points are page coordinates. */
const touch = (cdp: Cdp, type: "touchStart" | "touchMove", x: number, y: number) =>
  cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x, y }] });

const lift = (cdp: Cdp) => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

test.beforeEach(async ({ request }) => {
  const reset = await request.post("/api/dev/reset");
  expect(reset.ok()).toBe(true);
});

test("a finger that holds still and then moves picks a block up and puts it down", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 1600, height: 1200 } });
  const page = await context.newPage();
  await page.goto(BOARD);
  const cdp = await context.newCDPSession(page);

  // The itinerary card sits between the hero and the board, and the top of the page no longer shows
  // the whole board. Bring the board to the top of the window before measuring: the touch events
  // below are viewport coordinates, and so are the boxes.
  await page.evaluate(() => document.querySelector(".pl-board")?.scrollIntoView());

  const grip = page.getByLabel("Move Wine tasting");
  const target = row(page, 2, "morning");
  const from = await grip.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("could not measure the grip or where it was going");

  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  const endX = to.x + to.width / 2;
  const endY = to.y + to.height / 2;

  await touch(cdp, "touchStart", x, y);
  // Held still: this is the 220ms the sensor waits for, and the reason a scroll does not become a drag.
  await page.waitForTimeout(320);
  for (let step = 1; step <= 12; step++) {
    await touch(cdp, "touchMove", x + ((endX - x) * step) / 12, y + ((endY - y) * step) / 12);
    await page.waitForTimeout(20);
  }
  await expect(page.locator(".pl-drag-ghost")).toHaveCount(1);
  await lift(cdp);
  await page.waitForTimeout(200);

  await expect(blockIn(page, 2, "morning", "Wine tasting")).toHaveCount(1);
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toHaveCount(0);

  await context.close();
});

test("a finger that swipes without holding still scrolls, and picks nothing up", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 1600, height: 1200 } });
  const page = await context.newPage();
  await page.goto(BOARD);
  const cdp = await context.newCDPSession(page);

  const grip = page.getByLabel("Move Wine tasting");
  const from = await grip.boundingBox();
  if (!from) throw new Error("could not measure the grip");

  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;

  // Straight into a fast move, the way a scroll starts: no hold, so the sensor never arms.
  await touch(cdp, "touchStart", x, y);
  await touch(cdp, "touchMove", x + 40, y - 30);
  await touch(cdp, "touchMove", x + 120, y - 90);
  await touch(cdp, "touchMove", x + 220, y - 150);
  await lift(cdp);
  await page.waitForTimeout(200);

  await expect(page.locator(".pl-drag-ghost")).toHaveCount(0);
  await expect(blockIn(page, 1, "afternoon", "Wine tasting")).toHaveCount(1);
  await expect(blockIn(page, 2, "morning", "Wine tasting")).toHaveCount(0);

  await context.close();
});
