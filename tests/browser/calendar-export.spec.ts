import { expect, test } from "@playwright/test";
import { BOARD, EVENT, reset } from "./board";

// The plan, as a calendar somebody can actually open.
//
// Two doors, and they must agree: the .ics is a file a calendar imports (the event, its days, and every
// timed thing), and the Google link is one event with the whole plan in its text. A test that only read
// the strings the page renders would pass while both were broken, so this fetches the file the way a
// browser does and reads it.

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("the file downloads as a calendar, with the event and its timed things in it", async ({ page }) => {
  const response = await page.request.get(`/e/${EVENT}/calendar`);

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/calendar");
  expect(response.headers()["content-disposition"]).toContain(".ics");

  const body = await response.text();
  // A calendar rather than a document that mentions one.
  expect(body.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  expect(body.trimEnd().endsWith("END:VCALENDAR")).toBe(true);

  // The event itself, as an all-day entry across its own dates (the fixture is 27–29 November).
  expect(body).toMatch(/DTSTART;VALUE=DATE:20261127\r\n/);
  expect(body).toMatch(/DTEND;VALUE=DATE:20261130\r\n/);
  expect(body).toContain("SUMMARY:A weekend away");

  // And its timed things, one entry each — the fixture's walk is 09:30 on day two.
  expect(body).toMatch(/DTSTART:20261128T093000\r\n/);
  expect(body).toContain("SUMMARY:The long walk");

  // The day-by-day plan is in the all-day entry's text, escaped the way a calendar wants it.
  expect(body).toContain("Day 1");
  expect(body).toContain("DESCRIPTION:");
});

test("the itinerary offers both doors, and the Google one says the same dates", async ({ page }) => {
  await page.goto(`/e/${EVENT}/itinerary`);

  const apple = page.getByRole("link", { name: /Apple Calendar.*\.ics/ });
  await expect(apple).toHaveAttribute("href", `/e/${EVENT}/calendar`);

  const google = page.getByRole("link", { name: "Google Calendar" });
  const href = await google.getAttribute("href");
  expect(href).toContain("calendar.google.com/calendar/render");
  expect(href).toContain("dates=20261127%2F20261130");

  // The same dates the file carries, which is the point: two doors, one event.
  const file = await (await page.request.get(`/e/${EVENT}/calendar`)).text();
  expect(file).toContain("DTSTART;VALUE=DATE:20261127");
  expect(file).toContain("DTEND;VALUE=DATE:20261130");
});

test("the calendar is never cached, because a plan changes", async ({ page }) => {
  // This harness signs every request in as the board account (JOLLIMO_DEV_LOGIN), so "signed out" is not
  // expressible here — the session door is the same openEvent() every page behind here uses. What IS
  // this route's own business is that a stale copy never answers: a plan whose blocks moved would hand
  // back the old Tuesday.
  const response = await page.request.get(`/e/${EVENT}/calendar`);
  expect(response.headers()["cache-control"]).toBe("no-store");
});

test("the wall the plan is printed from is unchanged by any of it", async ({ page }) => {
  // The calendar links are no-print: a printed itinerary is the plan, not a pair of buttons.
  await page.goto(`/e/${EVENT}/itinerary`);
  await expect(page.locator("#calendar")).toBeVisible();
  const printed = await page.evaluate(() =>
    [...document.querySelectorAll("#calendar")].map((el) => el.className).join(" "),
  );
  expect(printed).toContain("no-print");

  // And the plan page still opens, which is the thing the calendar is made out of.
  await page.goto(BOARD);
  await expect(page.getByRole("heading", { name: "Plan", exact: true })).toBeVisible();
});
