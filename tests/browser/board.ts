import { expect, type Locator, type Page } from "@playwright/test";

// What every browser test needs: where the fixture lives, how to point at a row, and how to drag.
//
// Not a spec — no tests in here — so Playwright loads it as a module for the files that do.

export const EVENT = "22222222-2222-4222-8222-222222222222";
export const BOARD = `/e/${EVENT}/board`;
/** The same origin playwright.config.ts serves from. A manual context has to be told it. */
export const ORIGIN = "http://localhost:3210";

/** A row of the board: a day and one of its parts, or the tray. */
export const row = (page: Page, day: number | "pool", slot = "") =>
  page.locator(`[data-to-day="${day}"][data-to-slot="${slot}"]`).first();

export const blockIn = (page: Page, day: number | "pool", slot: string, label: string) =>
  row(page, day, slot).locator(`[data-block="${label}"]`);

/** Put the store back, so one test's move is not the next test's starting position. */
export async function reset(page: Page): Promise<void> {
  const reset = await page.request.post("/api/dev/reset");
  expect(reset.ok()).toBe(true);
}

/**
 * A point in the middle of something, kept inside the window.
 *
 * The clamping is not fussiness: a board is taller than a window, and a mouse event outside it never
 * arrives — so a test that aims at the middle of a card halfway down the page would drag to nowhere
 * and look exactly like a broken feature. When even the clamped point is off the element there is
 * nothing sensible to aim at, and it says so rather than failing somewhere stranger later.
 */
export async function point(page: Page, target: Locator): Promise<{ x: number; y: number }> {
  const box = await target.boundingBox();
  if (!box) throw new Error("could not measure what to aim at");

  const viewport = page.viewportSize() ?? { width: 1600, height: 1200 };
  const x = Math.min(box.x + box.width / 2, viewport.width - 4);
  const y = Math.min(box.y + box.height / 2, viewport.height - 4);

  if (x < box.x || x > box.x + box.width || y < box.y || y > box.y + box.height) {
    throw new Error(
      `nothing to aim at: ${JSON.stringify(box)} is outside a ${viewport.width}×${viewport.height} window`,
    );
  }
  return { x, y };
}

/**
 * Drag one thing onto another, the way a hand does it: press, move in steps, let go.
 *
 * The steps matter. The sensors start a drag once the pointer has moved a few pixels, and the board
 * decides what it is over from where the pointer is — a single jump from one place to another is not
 * the same gesture as a drag across.
 */
export async function dragOnto(page: Page, from: Locator, to: Locator): Promise<void> {
  await to.scrollIntoViewIfNeeded();
  await from.scrollIntoViewIfNeeded();

  const start = await point(page, from);
  const end = await point(page, to);

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(
      start.x + ((end.x - start.x) * step) / 12,
      start.y + ((end.y - start.y) * step) / 12,
    );
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
}

/** Drag a block by its grip onto a row. */
export const dragBlock = (page: Page, label: string, day: number | "pool", slot = "") =>
  dragOnto(page, page.getByLabel(`Move ${label}`), row(page, day, slot));

/** Drag somebody's name onto a block. */
export const dragNameOnto = (page: Page, name: string, blockLabel: string) =>
  dragOnto(page, page.locator(`[data-person="${name}"]`), page.locator(`[data-block="${blockLabel}"]`));

/** The per-person figure out of the hero, which is the page's own headline claim. */
export async function perPerson(page: Page): Promise<string> {
  const lede = await page.locator(".pl-page-hero p", { hasText: "each so far" }).innerText();
  const found = /([^\s]+) each so far/.exec(lede);
  if (!found) throw new Error(`no figure in "${lede}"`);
  return found[1];
}
