import { expect, type Locator, type Page } from "@playwright/test";

// What every browser test needs: where the fixture lives, how to point at a row, and how to drag.
//
// Not a spec — no tests in here — so Playwright loads it as a module for the files that do.

export const EVENT = "22222222-2222-4222-8222-222222222222";
export const BOARD = `/e/${EVENT}/board`;
/** Where the roster and each person's press link live. */
export const PEOPLE = `/e/${EVENT}/people`;
/** The same origin playwright.config.ts serves from. A manual context has to be told it. */
export const ORIGIN = "http://localhost:3210";

/** A row of the board: a day and one of its parts. */
export const row = (page: Page, day: number, slot = "") =>
  page.locator(`[data-to-day="${day}"][data-to-slot="${slot}"]`).first();

export const blockIn = (page: Page, day: number, slot: string, label: string) =>
  row(page, day, slot).locator(`[data-block="${label}"]`);

/**
 * Open a tile's panel, which is where the controls are.
 *
 * A card's face is a summary — what it is, when, what it costs, who is in — and pressing the title opens
 * the panel holding the questions ("What it is", "Move to…", "Who's in", who is looking after it). A test
 * that reaches for one of those presses the title first, like a person does. The money and the time stay
 * on the face and need none of this.
 */
export async function openTile(page: Page, label: string): Promise<void> {
  await page.locator(`[data-block="${label}"] .pl-block-title`).first().click();
  await expect(page.locator(".pl-block-sheet:target")).toBeVisible();
}

/** Close whatever panel is open, the way the Close button does. */
export async function closeTile(page: Page): Promise<void> {
  await page.locator(".pl-block-sheet:target .pl-block-sheet-head a").click();
  await expect(page.locator(".pl-block-sheet:target")).toHaveCount(0);
}

/**
 * A leftover: a block on no day, in the strip under the board.
 *
 * There is no row for it any more — the tray that used to be one is gone, so a block with no day has
 * nowhere to be dropped — which is why this is not `blockIn(page, "pool", …)`. It is the one thing on
 * the page in nobody's total, and its card says so.
 */
export const leftover = (page: Page, label: string) =>
  page.locator(`[data-not-on-a-day] [data-block="${label}"]`);

/** Put the store back, so one test's move is not the next test's starting position. */
export async function reset(page: Page): Promise<void> {
  const reset = await page.request.post("/api/dev/reset");
  expect(reset.ok()).toBe(true);
}

/**
 * Open the create form's "More options".
 *
 * The type, the audience, the headcount, the last day and the ticket questions all live inside one
 * disclosure now — the first glance is a name and a start date — so a spec that needs to choose a type
 * has to open it first. Idempotent: calling it twice is not two clicks, which matters because a click
 * on an already-open summary would close it.
 */
export async function moreOptions(page: Page): Promise<void> {
  const details = page.locator(".advanced-options");
  await expect(details).toBeVisible();
  if ((await details.getAttribute("open")) === null) {
    await details.locator("> summary").click();
  }
  await expect(page.locator("#module")).toBeVisible();
}

/** Choose the plan's type, from the disclosure it now lives in. */
export async function chooseKind(page: Page, kind: string): Promise<void> {
  await moreOptions(page);
  await page.getByLabel("What kind of plan?").selectOption(kind);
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
 * Put something in the middle of the window, rather than merely on screen.
 *
 * `scrollIntoViewIfNeeded` leaves an element wherever it first fits, which on a tall board is often the
 * very top of the viewport — underneath the sticky header, where a press lands on the navigation and
 * does nothing at all. That failure looks exactly like a broken drag, and it cost an afternoon.
 */
export async function bringIntoView(page: Page, target: Locator): Promise<void> {
  await target.evaluate((element) => element.scrollIntoView({ block: "center", inline: "center" }));
  await page.waitForTimeout(80);
}

/**
 * Drag one thing onto another, the way a hand does it: press, move, let go.
 *
 * The steps matter. The sensors start a drag once the pointer has moved a few pixels, and the board
 * decides what it is over from where the pointer is — a single jump from one place to another is not
 * the same gesture as a drag across.
 *
 * AND IT ROLLS THE BOARD WHEN THE TARGET IS OFF SCREEN, because a plan is taller than a window: the
 * name chips live near the top and the block somebody wants is often three days down. A wheel event
 * with the button still held moves the page under the pointer, which is what a hand does, and dnd-kit
 * follows the scroll — so the drop lands on the card rather than on whatever happens to be beside it.
 */
export async function dragOnto(page: Page, from: Locator, to: Locator): Promise<void> {
  await bringIntoView(page, from);
  const start = await point(page, from);

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();

  const viewport = page.viewportSize() ?? { width: 1600, height: 1200 };
  const header = 90;

  for (let leg = 0; leg < 8; leg++) {
    const box = await to.boundingBox();
    const onScreen =
      box && box.y > header && box.y + box.height < viewport.height - 20 && box.x + box.width > 0 && box.x < viewport.width;

    if (onScreen) {
      const end = await point(page, to);
      for (let step = 1; step <= 12; step++) {
        await page.mouse.move(
          start.x + ((end.x - start.x) * step) / 12,
          start.y + ((end.y - start.y) * step) / 12,
        );
        await page.waitForTimeout(16);
      }
      await page.mouse.up();
      return;
    }

    // Off screen: roll the board under the held pointer and look again. WHICH WAY IS THE TARGET'S OWN
    // POSITION, not whether it is past the bottom edge: a target half below the fold is off screen by
    // the test above and yet its top is still inside the window, and reading that as "above me" sent
    // the page up until it could not scroll any further. The board got shorter when the itinerary card
    // replaced the agreement section, and that is the state this used to get stuck in.
    const below = !!box && box.y + box.height / 2 > viewport.height / 2;
    await page.mouse.wheel(0, below ? 500 : -500);
    await page.waitForTimeout(120);
  }

  await page.mouse.up();
  throw new Error("could not bring the drop target into view while dragging");
}

/** Drag a block by its grip onto a row. A day, never the tray: there is no tray to drag anything into. */
export const dragBlock = (page: Page, label: string, day: number, slot = "") =>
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
