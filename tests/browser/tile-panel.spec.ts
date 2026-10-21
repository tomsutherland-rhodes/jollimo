import { expect, test } from "@playwright/test";
import { BOARD, ORIGIN, blockIn, openTile, reset } from "./board";

// THE FACE IS A SUMMARY; THE TILE EXPLODES IN A PANEL.
//
// A card used to carry its own controls — what it is, move to, who's in, who is looking after it — under
// a name, a time and a price. That is 84px of forms under 60px of facts, and it made a tile three times
// taller than what it said: a week did not fit on a screen, and the thing Joe needs to read at a glance
// was buried in the thing only the organiser needs.
//
// These hold the shape of the fix: what the face carries, what the panel carries, how it opens, and that
// it opens with no scripts — because a popup is the one place this app's "forms and links only" rule is
// usually broken.

const card = (page: import("@playwright/test").Page, label: string) =>
  page.locator(`[data-block="${label}"]`).first();

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("the face carries the summary and nothing else", async ({ page }) => {
  await page.goto(BOARD);

  // The face is the title line and the meta line — NOT the whole wrapper, which also contains the panel.
  const cardEl = card(page, "Wine tasting");
  const titleLine = cardEl.locator(".pl-block-top").first();
  const metaLine = cardEl.locator(".pl-block-meta").first();
  // What a person reads at a glance: the name, the money, the time, who is in.
  await expect(titleLine.locator(".pl-block-title")).toHaveText(/Wine tasting/);
  await expect(titleLine.locator(".pl-block-money > summary")).toHaveText("R150");
  await expect(metaLine.locator(".pl-block-time > summary")).toHaveText("14:00");
  await expect(metaLine).toContainText("2 of 4");
  await expect(metaLine).toContainText("shared");

  // And not one control from the panel. Those live in the same article, below the face — server-rendered,
  // so they work with the scripts off — but shut: a person reading the board never sees them.
  const faceText = (await titleLine.innerText()) + " " + (await metaLine.innerText());
  for (const question of ["What it is", "Move to…", "Who’s in", "Nobody looking after it"]) {
    expect(faceText, question).not.toContain(question);
  }
  await expect(cardEl.locator(".pl-block-sheet")).toBeHidden();

  // The card is a summary, so it is short: under 160px, against roughly 200 before the panel existed.
  const height = await cardEl.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  expect(height).toBeLessThan(160);
});

test("pressing the title opens the panel, and Close puts you back on the day", async ({ page }) => {
  await page.goto(BOARD);
  await openTile(page, "Wine tasting");

  // The panel is the tile exploded: the four questions, each a form.
  const panel = page.locator(".pl-block-sheet:target");
  await expect(panel.locator(".pl-block-sheet-head h3")).toHaveText("Wine tasting");
  for (const question of ["What it is", "Move to…", "Who’s in"]) {
    await expect(panel.locator("summary", { hasText: question }).first()).toBeVisible();
  }
  // A closed disclosure still CONTAINS its form — hidden, not absent. That is the point of one press:
  // the form is already there, it is just not on the screen.
  await expect(panel.locator('input[name="label"]')).toBeHidden();
  await panel.locator("summary", { hasText: "What it is" }).first().click();
  await expect(panel.locator('input[name="label"]')).toBeVisible();

  // Close returns to the day the block is on, and no panel is left on the screen.
  await panel.locator(".pl-block-sheet-head a").click();
  await expect(page).toHaveURL(/#day-\d+$/);
  await expect(page.locator(".pl-block-sheet-panel").first()).toBeHidden();
});

test("adding a plan opens the new tile, so nobody goes looking for the form", async ({ page }) => {
  await page.goto(BOARD);

  await page.locator("#day-1 form[data-add-block] button").click();

  // The redirect names the panel in the query, because a hash does not survive a server action's
  // redirect: without this the person would land on a blank card and have to press it to find out why.
  const panel = page.locator(".pl-block-sheet.is-open");
  await expect(panel).toBeVisible();
  const label = panel.locator('input[name="label"]');
  await expect(label).toBeVisible();
  await label.fill("A slow breakfast");

  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(blockIn(page, 0, "", "A slow breakfast")).toHaveCount(1);
});

test("the panel opens with the scripts off too", async ({ browser }) => {
  // The title is a link to the fragment, so this is the same mechanism every other disclosure here uses.
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: ORIGIN,
    viewport: { width: 1600, height: 1200 },
  });
  const page = await context.newPage();
  await page.goto(BOARD);

  await page.locator('[data-block="Wine tasting"] .pl-block-title').first().click();
  const panel = page.locator(".pl-block-sheet:target");
  await expect(panel).toBeVisible();
  await panel.getByText("Who’s in", { exact: true }).click();
  await expect(panel.locator('input[name="whoId"]').first()).toBeVisible();

  await context.close();
});
