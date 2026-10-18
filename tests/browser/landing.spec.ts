import { expect, test } from "@playwright/test";
import { ORIGIN, reset } from "./board";

// Where the front door puts you.
//
// It used to be a router: one event meant that event, several meant the list, and the rule was "land
// where the next action is". Home is the calendar now (see calendar.spec.ts), because "which of these
// needs me" is not a question any single event's page can answer — with one event, its dates are the
// whole grid and its outstanding work is the two lists, so the next action is still the first thing on
// the page rather than a redirect to a second one. What is left of the routing is the empty case,
// which is still the question rather than a page whose only content is a link to it.

test("with one event, the front door is the calendar that holds it", async ({ page }) => {
  await reset(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Your plans" })).toBeVisible();
  await expect(page.locator(".cal-grid")).toBeVisible();

  // The fixture's weekend is in November, so the month that holds it is where it shows.
  await page.goto("/?m=2026-11");
  await expect(page.locator('.cal-span[data-tone="accent"]').first()).toBeVisible();
  await expect(page.getByRole("link", { name: "A weekend away" }).first()).toBeVisible();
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

test("a signed-in visitor to the way in is sent on, not shown a sign-in box", async ({ page }) => {  // Which is also why the sample link on that page cannot be checked from here: the harness is always
  // signed in. tests/login-page.test.tsx renders the page with no session and asserts the link.
  await reset(page);
  await page.goto("/login");
  await expect(page).not.toHaveURL(/\/login/);
});

test("the page that makes an event says which event it is, and what it costs", async ({ page }) => {
  await page.goto("/start");

  // The harness account already has an event, so this is not the free one — and the price is said BEFORE
  // anything is typed rather than discovered at the end.
  const fee = page.locator("[data-fee]");
  await expect(fee).toHaveAttribute("data-fee", "paid");
  await expect(fee).toContainText("This one is");
  await expect(fee).toContainText("paid before you start");

  // And it does not pretend to have charged: there is no payment provider on this deployment, so the page
  // says the event will be created unbilled. A gate that refused without a way to pay would lock an
  // account out of its own product, which is worse than an unbilled event.
  await expect(fee).toContainText("nothing will be charged");

  // HOW PEOPLE GET IN: two switches, both off, both explained before they are switched.
  const seated = page.getByRole("checkbox", { name: /Seated/ });
  const passFee = page.getByRole("checkbox", { name: /Pass the 5% handling fee/ });
  await expect(seated).not.toBeChecked();
  await expect(passFee).not.toBeChecked();

  // Off is not a silence: the page says what off costs — the 5% comes out of what the organiser receives.
  await expect(page.locator("body")).toContainText("comes out of what you receive");
});
