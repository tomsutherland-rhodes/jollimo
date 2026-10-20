import { expect, test } from "@playwright/test";
import { BOARD, reset } from "./board";

// HOW MUCH OF THE WINDOW THE APP USES.
//
// The measure was a flat 1120px, which is right on a laptop, right on a phone, and wrong on a large
// desktop in a way that reads as a bug: a 2560px window got 720px of empty margin on each side — 56% of
// the screen — with the content marooned in the middle and the plan's day columns pinned at 290px while
// all that room sat unclaimed to their right.
//
// These assert the shape of the fix rather than a pixel: the page grows with the window, it stops growing
// before a line becomes unreadable, and the board's columns take the room they are given. A future
// change that quietly pins it back to one number fails here.

const measure = async (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const wrap = document.querySelector(".pl-wrap");
    const cols = [...document.querySelectorAll(".pl-board-col:not(.is-add)")].map((el) =>
      Math.round(el.getBoundingClientRect().width),
    );
    const board = document.querySelector(".pl-board");
    return {
      viewport: window.innerWidth,
      wrap: wrap ? Math.round(wrap.getBoundingClientRect().width) : null,
      gutter: wrap ? Math.round(wrap.getBoundingClientRect().x) : null,
      cols,
      scrollsSideways: board ? board.scrollWidth > board.clientWidth + 1 : null,
    };
  });

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("a big desktop gets a big page, not a phone floating in the middle", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1000 });
  await page.goto(BOARD);

  const wide = await measure(page);
  // 1600 at this width, which leaves 480px either side rather than 720.
  expect(wide.wrap).toBeGreaterThanOrEqual(1560);
  expect(wide.gutter).toBeLessThanOrEqual(500);
  // The board takes it too: the day columns grew well past their old fixed 290.
  expect(Math.max(...wide.cols)).toBeGreaterThan(400);
  expect(wide.scrollsSideways).toBe(false);
});

test("a laptop is left exactly as it was", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(BOARD);

  const laptop = await measure(page);
  // 1120 with an 80px margin, unchanged: the complaint was about big screens, and a laptop was right.
  expect(laptop.wrap).toBeLessThanOrEqual(1122);
  expect(laptop.wrap).toBeGreaterThanOrEqual(1100);
});

test("the measure stops before a line stops being readable", async ({ page }) => {
  await page.setViewportSize({ width: 3440, height: 1000 });
  await page.goto(BOARD);

  const ultra = await measure(page);
  // It stops at 1600 however much room there is. A wider column is not more product, it is longer lines.
  expect(ultra.wrap).toBe(1600);
});

test("a phone still stacks, one column the width of the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BOARD);

  const phone = await measure(page);
  // Every column is the wrap's width, because on a phone the board is a list of days, not a board.
  expect(phone.wrap).toBe(352);
  for (const width of phone.cols) expect(width).toBe(352);
  expect(phone.scrollsSideways).toBe(false);
});
