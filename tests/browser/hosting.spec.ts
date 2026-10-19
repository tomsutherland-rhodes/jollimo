import { expect, test, type Page } from "@playwright/test";
import { reset } from "./board";

// The fourth event type, created the way a person creates one.
//
// The three claims here are the three this type actually makes, and each of them would fail by
// looking at nothing if hosting were the trip's template under another name:
//
//   it is a WEEK, with no fourth question on the form to say so;
//   it shows the PACKING page the party and the BBQ both refuse, and not the Guests page;
//   the person coming to stay is ON THE ROSTER, named as a slot, so they can be given a link.
//
// Every wait is for an outcome rather than a load state: a server action answers with a redirect, and
// `load` belongs to the page being left.

const NAV = (page: Page) => page.getByRole("navigation", { name: "This event" });
const TABS = (page: Page) => NAV(page).locator(".pl-nav-links a");

/** Create a hosting event through /start, and land on it. Returns its id. */
async function startHosting(page: Page, name: string): Promise<string> {
  await page.goto("/start");
  await page.getByLabel("What kind of event").selectOption("hosting");
  await page.locator("#name").fill(name);
  await page.locator("#date").fill("2026-11-14");
  await page.locator("#headcount").fill("2");
  // This file is about what the hosting template contributes, and a new event is blank by default.
  await page.locator("#example").check();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });
  return page.url().replace(/\/$/, "").split("/").pop() as string;
}

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("a fourth type is offered by the question, and it is a week without asking", async ({ page }) => {
  await startHosting(page, "Ana comes to stay");

  // The form asked five things and not one of them was "how long", so seven days is the module's own
  // doing rather than the form's.
  await expect(page.getByRole("heading", { name: "Ana comes to stay" })).toBeVisible();
  await expect(page.getByText("7 days", { exact: false }).first()).toBeVisible();

  // The engine's pages, the packing page, and none of the party's.
  await expect(TABS(page)).toHaveText(["Overview", "Plan", "People", "Budget", "Packing"]);
  await expect(NAV(page).getByRole("link", { name: "Guests" })).toHaveCount(0);
});

test("the week it seeds is an arrival, a departure and something in between", async ({ page }) => {
  const id = await startHosting(page, "Ana comes to stay");
  await page.goto(`/e/${id}/board`);

  // Seven days on the plan. Named by id rather than counted by prefix: the rows inside a day carry
  // day-scoped ids too, so a count of everything beginning "day-" is the day plus six of its blocks.
  await expect(page.locator("#day-7")).toHaveCount(1);
  await expect(page.locator("#day-8")).toHaveCount(0);

  // The ends of the visit are where the visit actually starts and ends.
  await expect(page.locator('[data-block="Meet them at the station"]')).toHaveCount(1);
  await expect(page.locator('[data-block="The ride back"]')).toHaveCount(1);

  // The dinner is a DAY here rather than a block, which is the difference between a visit and a party
  // with the words changed.
  await expect(page.getByText("The dinner you cook").first()).toBeVisible();
});

test("the visitor is on the roster, named as a slot", async ({ page }) => {
  const id = await startHosting(page, "Ana comes to stay");
  await page.goto(`/e/${id}/people`);

  // The engine's people page, with both of them on it — read off the roster's own fields rather than
  // off the paragraph above them, because the roster is what every shared cost divides between.
  // "Your guest" is a prompt to rename rather than a name, the same bargain as travel's "First base".
  await expect(page.getByLabel("Person 1, name")).toHaveValue("You");
  await expect(page.getByLabel("Person 2, name")).toHaveValue("Your guest");
  // And nothing is on a guest list, because there is no list: the visitor is a participant.
  await expect(page.getByLabel("Person 3, name")).toHaveCount(0);
});

test("the packing page exists, and half of it is the house rather than a bag", async ({ page }) => {
  const id = await startHosting(page, "Ana comes to stay");
  await page.goto(`/e/${id}/packing`);

  // The list the party and the BBQ both refuse, meaning something else here: the spare room, the
  // kitchen, and what to tell the person coming to bring.
  await expect(page.getByText("The spare room").first()).toBeVisible();
  await expect(page.getByText("What to tell them to pack")).toBeVisible();
});

test("the money says the total is the host's bill, not an even split", async ({ page }) => {
  const id = await startHosting(page, "Ana comes to stay");

  // On the overview, which is where a person reads what the week comes to. The arithmetic is the
  // engine's — it divides between the two of them — and this sentence is what keeps the per-person
  // figure honest on an event that one person is paying for.
  await page.goto(`/e/${id}`);
  await expect(page.getByText(/group total is what you will actually spend/i)).toBeVisible();
});
