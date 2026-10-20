import { expect, test } from "@playwright/test";
import { BOARD, EVENT, moreOptions, reset } from "./board";

// The first question: who is this for?
//
// Two taps that change what the event MEANS rather than what it contains — who may press and whose
// money the figures are. These tests are about the tap and about one consequence of it that no other
// page can show: which figure the budget puts in its headline.

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("the way in asks who it is for, and answers 'for us' if you do nothing", async ({ page }) => {
  await page.goto("/start");
  // The audience, the type and the headcount all live under More options now.
  await moreOptions(page);

  const ours = page.getByRole("radio", { name: /For us/ });
  const theirs = page.getByRole("radio", { name: /For other people/ });
  await expect(ours).toBeVisible();
  await expect(theirs).toBeVisible();
  // The default is the old behaviour exactly: an event made without answering is ours.
  await expect(ours).toBeChecked();
  await expect(theirs).not.toBeChecked();

  // And it is a choice, not just a picture of one.
  await theirs.check();
  await expect(theirs).toBeChecked();
  await expect(ours).not.toBeChecked();
});

test("choosing 'for other people' makes an event whose money is the group's, not one person's", async ({ page }) => {
  await page.goto("/start");
  // The audience, the type and the headcount all live under More options now.
  await moreOptions(page);
  await page.getByRole("radio", { name: /For other people/ }).check();
  await page.locator("#name").fill("Xishan year 8 trip");
  await page.locator("#date").fill("2027-03-14");
  await page.locator("#headcount").fill("40");
  await page.getByRole("button", { name: "Start", exact: true }).click();

  // Wait for the DESTINATION, not for a load event: that event belongs to the page being left, so
  // reading the URL after it is a race the test loses on a fast machine.
  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });
  const made = page.url().replace(/\/$/, "");
  expect(made).toContain("/e/");

  await page.goto(`${made}/budget`);
  // THE MONEY'S AXIS IS THE HEADLINE. Arranging it for other people, the figure that matters is what
  // the whole thing costs whoever is paying: "R… in total", with the per-person figure in the lede.
  await expect(page.locator(".pl-page-hero h1")).toContainText("in total");
  await expect(page.locator(".pl-page-hero p", { hasText: "each" })).toBeVisible();
});

test("an event made the ordinary way still counts per person, and reads in the singular", async ({ page }) => {
  await page.goto("/start");
  // The audience, the type and the headcount all live under More options now.
  await moreOptions(page);
  await page.locator("#name").fill("Us lot in the Lakes");
  await page.locator("#date").fill("2027-04-02");
  // A trip defaults to a weekend now (travel's defaultDays), so the one-day case is asked for rather
  // than assumed: this test is about the singular reading, not about how long a new trip is.
  await page.locator("#endDate").fill("2027-04-02");
  await page.locator("#headcount").fill("6");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });

  // A one-day event, so the line under its own title has to say "1 day". It said "1 days, 0 nights"
  // until this commit — on the first screen a new event shows anybody.
  await expect(page.getByText("1 day, 0 nights")).toBeVisible();

  await page.goto(`${page.url().replace(/\/$/, "")}/budget`);
  await expect(page.locator(".pl-page-hero h1")).toContainText("per person");
});

test("the fixture, which is ours, is readable and printable without anybody passing anything first", async ({ page }) => {
  await page.goto(BOARD);
  // The artifact is one press away and nothing has to happen before it: nobody on the fixture has
  // agreed to anything, and the link is there anyway.
  await expect(page.getByRole("link", { name: "Open the itinerary" })).toBeVisible();
  await page.goto(`/e/${EVENT}/itinerary`);
  await expect(page.locator("[data-day]").first()).toBeVisible();
});
