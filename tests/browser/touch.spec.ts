import { expect, test, type Page } from "@playwright/test";
import { BOARD, blockIn } from "./board";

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
  // Taller than it was: the plan now carries the day's own controls and a details per block, so the
  // board is taller than a 1200px window shows. The drag is viewport-coordinate maths, so both ends of
  // it have to be on screen at once rather than merely in the document.
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 1600, height: 1800 } });
  const page = await context.newPage();
  await page.goto(BOARD);
  const cdp = await context.newCDPSession(page);

  // The itinerary card sits between the hero and the board, and the top of the page no longer shows
  // the whole board. Bring the board to the top of the window before measuring: the touch events
  // below are viewport coordinates, and so are the boxes.
  await page.evaluate(() => document.querySelector(".pl-board")?.scrollIntoView());

  const grip = page.getByLabel("Move Wine tasting");
  // A ROW WITH SOMETHING IN IT. The tray was the big obvious target — real size — and it is gone.
  // An empty period is only a few pixels tall, so "the middle of the morning row" is not reliably
  // inside it; day 2's morning holds a block, so its box is a box. What is being tested is
  // the gesture — hold, move, let go — not which row a finger can hit.
  const target = page.locator('[data-to-day="1"][data-to-slot="morning"]').first();
  const from = await grip.boundingBox();
  if (!from) throw new Error("could not measure the grip");

  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;

  await touch(cdp, "touchStart", x, y);
  // Held still: this is the 220ms the sensor waits for, and the reason a scroll does not become a drag.
  await page.waitForTimeout(320);

  // Measured AFTER the hold, and again just before the last move: a finger dragging near the bottom of
  // a long page scrolls it, so a box measured a second earlier is a box in the wrong place by the time
  // the finger arrives.
  let to = await target.boundingBox();
  if (!to) throw new Error("could not measure where it was going");
  const window = page.viewportSize() ?? { width: 0, height: 0 };
  for (const [what, box] of [["the grip", from], ["the target", to]] as const) {
    if (box.y < 0 || box.y + box.height > window.height) {
      throw new Error(`${what} is outside the window (y ${box.y}, height ${window.height}) — the board has outgrown the viewport again`);
    }
  }

  const aimAt = () => ({ x: to!.x + to!.width / 2, y: to!.y + to!.height / 2 });
  const first = aimAt();

  for (let step = 1; step <= 10; step++) {
    await touch(cdp, "touchMove", x + ((first.x - x) * step) / 12, y + ((first.y - y) * step) / 12);
    await page.waitForTimeout(20);
  }

  to = await target.boundingBox();
  if (!to) throw new Error("could not re-measure where it was going");
  const aim = aimAt();
  await touch(cdp, "touchMove", aim.x, aim.y);
  await page.waitForTimeout(40);

  // What is actually under the finger, asked of the page rather than assumed — before letting go, so a
  // failure says "the finger was over the gap between columns" rather than "the block did not move".
  // `elementsFromPoint` rather than `elementFromPoint`, because the topmost thing under a finger in the
  // middle of a drag is the ghost being carried, and the row it is over is the next one down.
  const under = await page.evaluate(
    (p) => {
      for (const el of document.elementsFromPoint(p.x, p.y)) {
        const rowEl = el.closest("[data-to-day]");
        if (rowEl) return { day: rowEl.getAttribute("data-to-day") };
      }
      return { day: "?" };
    },
    aim,
  );
  expect(under).toEqual({ day: "1" });

  await expect(page.locator(".pl-drag-ghost")).toHaveCount(1);
  await lift(cdp);
  await page.waitForTimeout(200);

  // The board says what it did, and on a move that worked it says nothing. Asserting that here means a
  // failure reads as the page's own sentence ("that is not somewhere a block can go") rather than as a
  // block that silently did not move — which is the difference between a five-minute fix and an hour.
  await expect(page.locator(".pl-board-status")).toHaveText("");

  await expect(blockIn(page, 1, "morning", "Wine tasting")).toHaveCount(1);
  await expect(blockIn(page, 0, "afternoon", "Wine tasting")).toHaveCount(0);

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
