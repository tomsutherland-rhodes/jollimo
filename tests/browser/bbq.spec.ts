import { expect, test, type Page } from "@playwright/test";
import { chooseKind, moreOptions, reset } from "./board";

// The third event type, driven the way a person drives it.
//
// Registering a type is all it takes for the question to offer it — that claim was made in /start's
// own comment when there was one type, and this is the second test that can see it pay off. A BBQ is
// created through the form, and what comes back is the engine's pages, the Guests page, NO PACKING,
// and a day that is a fifty-person BBQ rather than a party in different words.
//
// The seed is the whole of what a third type contributes, so that is what is read here: the shopping
// with its quantities, the fire going on before anybody eats, and the borrowed things with a day to
// go back. If the BBQ were the party under another name, this file would pass by looking at nothing.
//
// Every wait is for an OUTCOME (an assertion that retries), never for a load state: a server action
// answers with a redirect, and `load` belongs to the page being left.

const NAV = (page: Page) => page.getByRole("navigation", { name: "This event" });
const TABS = (page: Page) => NAV(page).locator(".pl-nav-links a");

/** Create a BBQ through /start, and land on it. Returns its id. */
async function startBbq(page: Page, name: string): Promise<string> {
  await page.goto("/start");
  await chooseKind(page, "bbq");
  await page.locator("#name").fill(name);
  await page.locator("#date").fill("2026-11-14");
  await page.locator("#headcount").fill("5");
  // THIS FILE IS ABOUT THE SEED, so it asks for it: a new event is blank by default, and every claim
  // below is about what the BBQ template contributes.
  await page.locator("#example").check();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });
  return page.url().replace(/\/$/, "").split("/").pop() as string;
}

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("a third type is offered by the question, and comes back as a day with no packing", async ({ page }) => {
  await page.goto("/start");
  // The kind lives under More options now.
  await moreOptions(page);

  // Four, in the order the registry holds them. The form asked which kind the moment there was more
  // than one; a third is one line in the module list and one more option here, and so is a fourth.
  const kindField = page.getByLabel("What kind of plan?");
  await expect(kindField.locator("option")).toHaveText([
    "Travel — Days, places, what it costs and what to pack.",
    "Party — One day, what it costs, and who is invited.",
    "BBQ — One day, the shopping, the fire and who is doing what.",
    "Hosting — A friend comes to stay, and you have a week to fill.",
  ]);

  const id = await startBbq(page, "Fifty in the garden");

  await expect(TABS(page)).toHaveText(["Overview", "Plan", "Guests", "People", "Budget", "Share"]);
  // NO PACKING, the same absence the party makes and for a better reason: nobody packs for a BBQ.
  await expect(NAV(page).getByRole("link", { name: "Packing" })).toHaveCount(0);
  // And travel still has its list, so this is the module deciding rather than the page going.
  await page.goto("/e/22222222-2222-4222-8222-222222222222");
  await expect(NAV(page).getByRole("link", { name: "Packing" })).toHaveCount(1);

  // The event the form made is a BBQ with one day on it, and it opens on its own overview rather
  // than on an empty page.
  await page.goto(`/e/${id}`);
  await expect(page.getByRole("heading", { name: "Fifty in the garden" })).toBeVisible();
});

test("the seeded day is a fifty-person BBQ, shopping and all", async ({ page }) => {
  const id = await startBbq(page, "Fifty in the garden");
  await page.goto(`/e/${id}/board`);

  // The day the fire is lit on, before anybody eats, and the eating itself — read off the board,
  // which is where a block's own facts are: its words, its time, and what it costs.
  const light = page.locator('[data-block="Light the fire"]');
  const eat = page.locator('[data-block="Eat"]');
  await expect(light).toContainText("11:30");
  await expect(eat).toContainText("13:30");

  // The meat is one order for the fifty people the seed shops for — 12kg at R280 a kilogram — bought
  // once and divided between the five the create form put on the roster. So the figure on the card is
  // one person's share of it and not the whole order, which is what "shared" beside it says. Read as
  // digits rather than with a currency symbol: the create form's own default is what a new event is
  // in, and the seed takes the event's currency rather than having one of its own.
  await expect(eat).toContainText("shared");
  // The figure is its own control now: the amount on the card is the thing you press to change it.
  await expect(eat.locator(".pl-block-money > summary")).toHaveText(/672/);
  // The cake is deliberately nothing rather than a made-up figure: no number is drawn for it, and the
  // control says so in the muted voice instead of inventing one.
  const cake = page.locator('[data-block="The cake"] .pl-block-money');
  await expect(cake).toHaveClass(/is-unpriced/);
  await expect(cake.locator("summary")).toHaveText("Add a price");

  // THE QUANTITIES ARE THE SEED'S REAL CONTRIBUTION, and they live in the detail a block carries —
  // which the board's one-line row does not show, because the row is the arrangement rather than the
  // words. So they are read where a host reads them: the block's own form on the plan ("What it is"),
  // addressed by the block's POSITION in the day. The position is written down here rather than
  // searched for because it IS part of what the seed promises: the day is in the order it happens, and
  // a block that moved would have moved the day.
  await page.goto(`/e/${id}/board`);
  // 1-based like the old positional labels were: `at(6)` is the sixth thing on day one, which is the
  // item the day's order promises rather than whatever the DOM happens to put first.
  const at = (n: number) => page.locator(`#day-1 [data-block-index="${n - 1}"]`);
  const detailFor = (n: number) => at(n).locator('input[name="detail"]');

  // The shopping, with the quantities a host would otherwise work out at midnight: 12kg of meat for
  // fifty, sixty rolls, salads, and ice measured in kilograms. This is the sentence that makes the
  // seed a BBQ rather than a party's day with the words changed.
  await expect(at(6).locator('input[name="label"]')).toHaveValue("Eat");
  await expect(detailFor(6)).toHaveValue(/12kg of meat/);
  await expect(detailFor(7)).toHaveValue(/Sixty rolls/);
  await expect(detailFor(7)).toHaveValue(/12kg of ice/);
  await expect(detailFor(10)).toHaveValue(/halloumi/);
  await expect(detailFor(4)).toHaveValue(/bags of coals/);

  // The borrowed things, and when they go back — the fact that is only ever in somebody's head.
  await expect(detailFor(2)).toHaveValue(/back in the hall on the Monday/);
  await expect(detailFor(9)).toHaveValue(/back with them on the Tuesday/);
  await expect(detailFor(9)).toHaveValue(/ice boxes are borrowed/);
});

test("the areas a BBQ has are on the People page, with nobody on any of them", async ({ page }) => {
  const id = await startBbq(page, "Fifty in the garden");
  await page.goto(`/e/${id}/people`);

  // The seed writes the thirteen areas down and puts nobody on them, so a new BBQ says what it is
  // missing rather than showing an empty page — and every one of them offers a name.
  const gaps = page.locator('#roles [data-on="nobody"]');
  await expect(gaps).toHaveCount(13);
  await expect(page.locator('#roles [data-role="The fire"]')).toContainText("Nobody looking after it yet");
});
