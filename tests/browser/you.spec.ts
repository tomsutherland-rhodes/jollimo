import { expect, test, type Page } from "@playwright/test";
import { PEOPLE, reset } from "./board";

// Who's in, served by the person.
//
// The fixture's roster has four people on it, and every one of them has a press link on the People
// page — which is the case the whole feature exists for: somebody with no account, reached by a link
// somebody handed them.
//
// What is being proved here is not "a page renders". It is that a person with no account can change
// what they owe, that the change is real, and that a proxy's answer is recorded as a proxy's.

/** The press link the People page offers for one person, as the organiser would copy it. */
async function theirLink(page: Page, name: string): Promise<string> {
  await page.goto(PEOPLE);
  const row = page.locator(`[data-person="${name}"]`);
  await row.locator("summary", { hasText: "Their answer link" }).click();
  const href = await row.locator("code").first().innerText();
  return href.trim();
}

const figure = (page: Page) => page.locator('[data-figure="mine"]');
const wine = (page: Page) => page.locator("li", { hasText: "Wine tasting" }).first();

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("a person's own link opens their page, with no account and nothing else of the trip", async ({ page }) => {
  await page.goto(await theirLink(page, "Sage"));

  await expect(page.getByRole("heading", { name: /Hello Sage/ })).toBeVisible();
  await expect(figure(page)).toBeVisible();
  // It is not the app: no tabs, no board, no budget. A press link answers and shows nothing else.
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.locator(".pl-board")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Budget|Packing|Plan/ })).toHaveCount(0);
});

test("answering a thing moves that person's money, and says what they said", async ({ page }) => {
  await page.goto(await theirLink(page, "Sage"));
  const before = await figure(page).innerText();

  await page.getByRole("button", { name: "I am out of Wine tasting" }).click();

  await expect(wine(page)).toContainText("You're out");
  // The wine is shared between four, so saying out takes a quarter of it off her figure. The figure is
  // the point of the page: an answer that did not move it would be a form that recorded nothing.
  await expect(figure(page)).not.toHaveText(before);
});

test("an answer survives a reload, because it is the plan that changed", async ({ page }) => {
  await page.goto(await theirLink(page, "Sage"));
  await page.getByRole("button", { name: "I am out of Wine tasting" }).click();
  await expect(wine(page)).toContainText("You're out");

  await page.reload();
  await expect(wine(page)).toContainText("You're out");
});

test("somebody handed the link answers FOR the person, and it is recorded as theirs", async ({ page }) => {
  const link = await theirLink(page, "Sage");
  await page.goto(`${link}?as=proxy`);

  await expect(page.getByRole("heading", { name: /Answering for Sage/ })).toBeVisible();
  await page.getByRole("button", { name: "I am out of Wine tasting" }).click();

  // The page says whose answers these are, and that they were given for her rather than by her — which
  // is the difference between a proxy and borrowing somebody's account.
  await expect(wine(page)).toContainText("answered for you");
});

test("a link that is not ours says so, rather than guessing", async ({ page }) => {
  await page.goto("/you/not-a-real-token");
  await expect(page.getByRole("heading", { name: "This link is not ours" })).toBeVisible();

  // And a token that is the right shape but signed with something else, which is the forgery that
  // matters: it claims to be for Sage.
  await page.goto("/you/ZXY0MDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDA6c2FnZQ.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  await expect(page.getByRole("heading", { name: "This link is not ours" })).toBeVisible();
});
