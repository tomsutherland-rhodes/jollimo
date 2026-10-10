import { expect, test } from "@playwright/test";
import { EVENT, ORIGIN, reset } from "./board";

// Where the front door puts you.
//
// The rule is "land where the next action is", and it replaced one answer for everybody: /events, which
// for a person with a single trip is an interstitial between them and their trip, and for a person with
// nothing is a page whose only content is a link to the question they should have been asked.

test("with one event, the front door is the event", async ({ page }) => {
  await reset(page);
  await page.goto("/");

  await expect(page).toHaveURL(new RegExp(`/e/${EVENT}$`));
  // And it is the Overview, not somewhere further in: a trip of ours is a document to read.
  await expect(page.locator(".pl-page-hero, h1").first()).toBeVisible();
});

test("with nothing yet, the front door is the question", async ({ page }) => {
  // The fixture always has an event in it, so this is the only way to meet the app the way a new
  // person meets it.
  const wiped = await page.request.post("/api/dev/reset?empty=1");
  expect(wiped.ok()).toBe(true);

  await page.goto("/");
  await expect(page).toHaveURL(/\/start$/);
  await expect(page.getByRole("radio", { name: /For us/ })).toBeVisible();
});

test("a real plan can be read without an account, and it is the app rather than a picture of it", async ({ browser }) => {
  // A context of its own: no cookies, nothing signed in, which is how a stranger arrives.
  const context = await browser.newContext({ baseURL: ORIGIN, viewport: { width: 1200, height: 1000 } });
  const page = await context.newPage();

  await page.goto("/sample");
  await expect(page.getByRole("heading", { name: "What a plan looks like" })).toBeVisible();
  // The sample is the reference pack rendered by the real components, so the money has to add up on it
  // exactly as it does on anybody's trip — this figure is computed, not written down.
  await expect(page.locator("body")).toContainText("Lisbon");
  await expect(page.getByText(/per person/).first()).toBeVisible();
  await expect(page.locator(".pl-tl").first()).toBeVisible();
  await context.close();
});

test("a signed-in visitor to the way in is sent on, not shown a sign-in box", async ({ page }) => {
  // Which is also why the sample link on that page cannot be checked from here: the harness is always
  // signed in. tests/login-page.test.tsx renders the page with no session and asserts the link.
  await reset(page);
  await page.goto("/login");
  await expect(page).not.toHaveURL(/\/login/);
});
