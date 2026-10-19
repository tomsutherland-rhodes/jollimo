import { expect, test } from "@playwright/test";
import { reset } from "./board";

// The two things taken from the standalone finance module, driven in the app.
//
// BREAK-EVEN. Every other figure on the money page says what the event comes to; none says what has to
// happen for it to be worth doing. For a type that can sell, that question is places — the group's whole
// outlay divided by what one place keeps. Only a sellable type is offered the price, because a trip among
// friends is a cost being split and a break-even on it would be a question nobody asked.
//
// THE CSV. A spreadsheet is a download, so it is a link and a GET, and the route reads this page's own
// arithmetic rather than a second implementation of it.

/** Create a party through /start, with the example plan so there is money in it. */
async function startParty(page: import("@playwright/test").Page, name: string): Promise<string> {
  await page.goto("/start");
  await page.getByLabel("What kind of event").selectOption("party");
  await page.locator("#name").fill(name);
  await page.locator("#date").fill("2026-08-15");
  await page.locator("#headcount").fill("4");
  await page.locator("#example").check();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });
  return page.url().replace(/\/$/, "").split("/").pop() as string;
}

const setPrice = async (page: import("@playwright/test").Page, price: string) => {
  await page.locator("details[data-money-numbers] > summary").click();
  await page.locator("#ticketPrice").fill(price);
  await page.getByRole("button", { name: "Save these numbers" }).click();
};

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("a party can be priced per place, and the page says how many have to sell", async ({ page }) => {
  const id = await startParty(page, "Forty in the garden");
  await page.goto(`/e/${id}/budget`);

  // A sellable type is offered the price; before one is set the page says what it will do with it.
  await page.locator("details[data-money-numbers] > summary").click();
  await expect(page.locator("#ticketPrice")).toBeVisible();
  await page.locator("details[data-money-numbers] > summary").click();
  await expect(page.locator("body")).toContainText("Put a price on a place");

  await setPrice(page, "60");

  // The card, and the sentence that says whether the plan reaches it. The currency is whatever the event
  // was made in — a new party takes the app's default — so the assertion is about the places and the price,
  // not about the symbol.
  await expect(page.locator(".pl-stat", { hasText: "Break-even" })).toContainText(/places? at \S*60/);
  const said = page.locator("[data-break-even]");
  await expect(said).toBeVisible();
  await expect(said).toContainText("to cover");
  await expect(said).toContainText(/in hand|short/);
});

test("a type that cannot sell is never asked for a price", async ({ page }) => {
  // The fixture is a trip among friends: a cost being split, and no break-even in sight.
  await page.goto("/e/22222222-2222-4222-8222-222222222222/budget");
  await page.locator("details[data-money-numbers] > summary").click();

  await expect(page.locator("#ticketPrice")).toHaveCount(0);
  await page.locator("details[data-money-numbers] > summary").click();
  await expect(page.locator(".pl-stat", { hasText: "Break-even" })).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Put a price on a place");
});

test("the money table downloads as a CSV that agrees with the page", async ({ page }) => {
  const id = await startParty(page, "The gala");
  await page.goto(`/e/${id}/budget`);

  // The figure the page shows, so the file can be held to it.
  const perPerson = await page.locator(".pl-stat", { hasText: "Per person" }).locator(".pl-stat-v").first().innerText();

  await expect(page.getByRole("link", { name: "Download as CSV" })).toBeVisible();
  const response = await page.request.get(`/e/${id}/budget/export`);

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/csv");
  expect(response.headers()["content-disposition"]).toContain("the-gala-budget.csv");

  const body = await response.text();
  expect(body).toContain("Day,Date,Where,What");
  expect(body).toContain("Day total");
  expect(body).toContain("Whole party, per person");
  // The number on the page is in the file, to the penny: the file is not a second opinion.
  const figure = perPerson.replace(/[^\d.]/g, "");
  expect(body).toContain(Number(figure).toFixed(2));
});
