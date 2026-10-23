import { expect, test, type Page } from "@playwright/test";
import { BOARD, EVENT, openTile, reset } from "./board";

// the plan, which is now the only place a plan is written.
//
// This file replaces editor.spec.ts. The Days page is gone — every field it held is on the plan, in the
// day's own header or in the block's own "What it is" — so what used to be two pages of tests is one,
// and the claims are the ones that were always the point: a save works, it lands back on the thing it
// changed, and what it changes is the plan the budget page reads.

const DAY_ONE = "#day-1";
const BUDGET = `/e/${EVENT}/budget`;

const dayOne = (page: Page) => page.locator(DAY_ONE);

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(BOARD);
});

test("a day's own words are written on the plan, and they stay", async ({ page }) => {
  const day = dayOne(page);
  await day.locator("[data-day-edit] summary").click();
  await day.locator('[data-day-edit] input[name="title"]').fill("The long Saturday");
  await day.locator('[data-day-edit] textarea[name="note"]').fill("Nothing before noon.");
  await day.locator("[data-day-edit]").getByRole("button", { name: "Save the day" }).click();

  // The day's head says the new words, which is the page reading back what was just written.
  await expect(day.locator(".pl-day-date")).toContainText("The long Saturday");
  // And the blocks that were on the day are still on it: saveDayFields() writes the day's words and
  // puts its blocks back, which is the whole reason it is not saveDay().
  await expect(day.locator("[data-block-fields]")).not.toHaveCount(0);
});

test("a blank line can be added to a day and filled in without going anywhere", async ({ page }) => {
  await dayOne(page).getByRole("button", { name: "＋ Add a plan" }).click();

  // The new block arrives with its fields already open — a block with no name is a block somebody is
  // about to write, so the form is not something to go and find.
  const fields = dayOne(page).locator("[data-block-fields][open]");
  await expect(fields).toHaveCount(1);

  await fields.locator('input[name="label"]').fill("The long lunch");
  await fields.locator('input[name="cost"]').fill("120");
  await fields.getByRole("button", { name: "Save", exact: true }).click();

  const card = dayOne(page).locator('[data-block="The long lunch"]');
  await expect(card).toBeVisible();
  // Closed again now that it has a name, and showing the money it was given.
  await expect(card.locator(".pl-block-money > summary")).toContainText("120");

  // The second level is where the decisions are, and it asks them in words a person can answer.
  await openTile(page, "The long lunch");
  await card.locator("[data-block-fields] > summary").click();
  const more = card.locator("[data-block-more]");
  await more.locator("summary").click();
  await expect(more.getByLabel("What kind of thing")).toContainText("Something to do");
  await expect(more.getByLabel("How to split it")).toContainText("Split this total between everyone");
});

test("an empty day reads as an invitation to add the first plan, not four empty time buckets", async ({ page }) => {
  const start = await page.request.post("/api/dev/reset?empty=1");
  expect(start.ok()).toBe(true);

  // Create the event with its dates, keeping the plan blank.
  await page.goto("/start");
  await page.locator("#name").fill("A simple weekend");
  await page.locator("#date").fill("2026-11-14");
  await page.locator(".advanced-options > summary").click();
  await page.locator("#endDate").fill("2026-11-15");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });

  const id = page.url().replace(/\/$/, "").split("/").pop();
  await page.goto(`/e/${id}/board`);
  const day = dayOne(page);
  await expect(day.locator("[data-empty-day]")).toContainText("Nothing planned yet.");
  await expect(day.locator("[data-add-block]")).toContainText("Add a plan");
  await expect(day.locator('[data-to-slot="morning"]')).toHaveCount(0);
  await expect(day.locator('[data-to-slot="afternoon"]')).toHaveCount(0);
  await expect(day.locator('[data-to-slot="evening"]')).toHaveCount(0);
});

test("the price is changed on the card, where the number is read", async ({ page }) => {
  // The one figure a person adjusts while looking at the whole week, so the card is where it can be
  // changed: the amount IS the handle, and what opens is one number and how it is paid.
  const card = page.locator('[data-block="Lunch on the road"]');
  const money = card.locator(".pl-money-form");
  await card.locator(".pl-block-money > summary").click();
  // Scoped to the money form: the block's own form further down the card also has a `cost` field, and
  // the two are different writes to the same number.
  await money.locator('input[name="cost"]').fill("260");
  await money.getByRole("button", { name: "Save", exact: true }).click();

  // Back on the plan and reading the plan back: the card says 260 because the plan says 260.
  await expect(page.locator('[data-block="Lunch on the road"] .pl-block-money > summary')).toHaveText("R260");
});

test("a row reads by the clock, not by the order things were added to it", async ({ page }) => {
  // The row is a filter over the day's list, and the list is in insertion order, so the two can
  // disagree. Day two holds "The long walk" FIRST and "Braai" third; give the walk a time after the
  // braai and the evening row must draw the braai on top, because 19:00 comes before 19:30.
  const dayTwo = page.locator("#day-2");
  const walk = dayTwo.locator('[data-block="The long walk"]');

  await walk.locator(".pl-block-time > summary").click();
  await walk.locator('select[name="time"]').selectOption("19:30");
  await walk.getByRole("button", { name: "Set the time" }).click();

  // Wait for the write to land before reading the order: a server action answers with a redirect, and
  // evaluateAll below does not retry the way an expect() does.
  const evening = dayTwo.locator('[data-to-slot="evening"]');
  await expect(evening.locator('[data-block="The long walk"]')).toHaveCount(1);

  const order = await evening
    .locator("[data-block]")
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-block")));

  expect(order).toEqual(["Braai", "The long walk"]);
});

test("a save leaves the page where it was", async ({ page }) => {
  // Every write on the plan is a form post that ends in a redirect back to the plan — that is what
  // makes the page work with the scripts off. What it used to cost was the scroll position: the
  // redirect carries #day-N, so saving something halfway down a day threw you back to the top of that
  // day, and on a phone a day is most of a screen.
  await page.setViewportSize({ width: 1440, height: 600 });
  await page.goto(BOARD);

  const card = page.locator('[data-block="Lunch on the road"]');
  await card.locator(".pl-block-money > summary").click();
  const money = card.locator(".pl-money-form");

  // Put the card itself at the top of the window, so the measurement below is the app's doing rather
  // than Playwright scrolling the Save button into view before it clicks it.
  await card.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await money.locator('input[name="cost"]').fill("210");

  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(100);

  await money.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator('[data-block="Lunch on the road"] .pl-block-money > summary')).toHaveText("R210");

  const after = await page.evaluate(() => window.scrollY);
  expect(Math.abs(after - before)).toBeLessThan(60);
});

test("a shared price is entered whole and shown per person, and saving it again does not divide it twice", async ({
  page,
}) => {
  // Firewood is R60 paid once between the four of them, so the card shows one person's share — and the
  // box it opens on holds the WHOLE amount. If the field showed the share, pressing Save without
  // changing anything would halve the bill again, and again the time after that.
  const shared = page.locator('[data-block="Firewood"] .pl-block-money');
  await expect(shared.locator("summary")).toHaveText("R15");

  await shared.locator("summary").click();
  await expect(shared.locator('.pl-money-form input[name="cost"]')).toHaveValue("60");
  await shared.locator(".pl-money-form").getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.locator('[data-block="Firewood"] .pl-block-money > summary')).toHaveText("R15");
});

test("a block with no price offers one rather than pretending it has one", async ({ page }) => {
  // The walk costs nothing, and the card says so in the muted voice instead of drawing R0 — the same
  // bargain as "Add a time" beside it.
  const card = page.locator('[data-block="The long walk"] .pl-block-money');
  await expect(card.locator("summary")).toHaveText("Add a price");
  await expect(card).toHaveClass(/is-unpriced/);
});

test("a leftover has no price control, because a price there counts for nothing", async ({ page }) => {
  // A block with no day is in nobody's total, and its card says "not counted". An editor there would be
  // changing a figure the page has just told you does not count.
  const leftover = page.locator('[data-block="A swim"]');
  await expect(leftover).toContainText("not counted");
  await expect(leftover.locator(".pl-block-money")).toHaveCount(0);
});

test("what is written on a block is the plan the budget page reads", async ({ page }) => {
  // One article, edited and then asserted on: the day's rows are a filter over the day's own list, so
  // "the first cost badge on the page" is not necessarily the block that was just written.
  const article = dayOne(page).locator("article.pl-block").first();
  // The fields live in the tile's panel, so the tile is opened first — the press a person makes.
  await article.locator(".pl-block-title").click();
  const fields = page.locator(".pl-block-sheet:target [data-block-fields]");
  const cost = fields.locator('input[name="cost"]');
  const was = await (async () => {
    // The outer summary, not the one inside "More": the block's form has two levels now, so an
    // unscoped `summary` is two elements.
    await article.locator("[data-block-fields] > summary").click();
    return cost.inputValue();
  })();
  expect(was).not.toBe("500");

  await cost.fill("500");
  await fields.getByRole("button", { name: "Save", exact: true }).click();

  // The save answers with a redirect, so wait for the PLAN rather than for the form: 500 shared between
  // four people is 125 each, and that is the number the money page has to agree with.
  const card = page.locator("#day-1 article.pl-block").first();
  await expect(card.locator(".pl-block-money > summary")).toHaveText("R125");

  await page.goto(BUDGET);
  await expect(page.locator("body")).toContainText("R125");
});

test("a block taken off the plan is gone, and one press puts it back", async ({ page }) => {
  // The tray used to be the first step of a two-step delete. It is one press now, and the plan's undo
  // is the way back — the same undo that covers every other change on this page.
  const article = dayOne(page).locator("article.pl-block").first();
  await expect(article).toBeVisible();
  // The name comes off the card that carries it — the draggable wrapper, not the article inside it.
  const name = await dayOne(page).locator("[data-block]").first().getAttribute("data-block");
  expect(name).toBeTruthy();

  await article.locator(".pl-block-title").click();
  const panel = page.locator(".pl-block-sheet:target");
  await panel.getByText("Move to…").click();
  await panel.getByRole("button", { name: "Take it off the plan" }).click();

  await expect(page.locator(`[data-block="${name}"]`)).toHaveCount(0);

  await page.getByRole("button", { name: "Undo the last change" }).click();
  await expect(page.locator(`[data-block="${name}"]`)).toHaveCount(1);
});

test("the old Days address lands on the plan rather than a page that is not there", async ({ page }) => {
  // A bookmark, a history entry, a link in a handover written last week. The editor is gone; the
  // address is not allowed to be a 404 because somebody remembered it the old way.
  await page.goto(`/e/${EVENT}/edit`);
  await expect(page).toHaveURL(new RegExp(`/e/${EVENT}/board$`));
  await expect(page.locator(DAY_ONE)).toBeVisible();
});
