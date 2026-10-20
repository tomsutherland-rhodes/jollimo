import { expect, test } from "@playwright/test";
import { chooseKind, moreOptions, reset } from "./board";

// The second event type, driven the way a person drives it.
//
// Two claims, and they are the two the party module exists to make.
//
// THE FIRST is that registering a type is all it takes for the question to appear. /start has always
// said the event-type field only exists once there is more than one to choose from, and until now
// there was exactly one — so this is the first test that can see the field at all. It creates a party
// through the form and then reads the tabs the event came back with: the engine's pages, plus Guests,
// and NO PACKING. That last absence is the whole of "a module is a lens on the engine": the same
// engine, the same pages where they are wanted, and one of them not shown because a party has no
// packing list.
//
// THE SECOND is the numbers a host actually wants off a guest list — coming, still to answer, and
// heads to cater for — moving when a guest is added and answered. The heads count is the one that
// matters: it is coming PLUS plus-ones, and it does not include anybody who has not answered.
//
// Every wait here is for an OUTCOME (an assertion that retries), never for a load state: a server
// action answers with a redirect, and `load` belongs to the page being left.

const NAV = (page: import("@playwright/test").Page) => page.getByRole("navigation", { name: "This event" });

/** Just the tabs: the brand at the left of the nav is the event's name, not a page of it. */
const TABS = (page: import("@playwright/test").Page) => NAV(page).locator(".pl-nav-links a");

/** A guest row, addressed by the name it holds — which is how a person sees the list too. */
const guestRow = (page: import("@playwright/test").Page, name: string) => page.locator(`[data-guest="${name}"]`);

const count = (page: import("@playwright/test").Page, which: "coming" | "waiting" | "heads") =>
  page.locator(`[data-count="${which}"] [data-count-value]`);

/** Create a party through /start, and land on it. Returns its id. */
async function startParty(page: import("@playwright/test").Page, name: string): Promise<string> {
  await page.goto("/start");
  await chooseKind(page, "party");
  await page.locator("#name").fill(name);
  await page.locator("#date").fill("2026-08-15");
  await page.locator("#headcount").fill("4");
  // This file is about what the party template contributes; a new event is blank by default.
  await page.locator("#example").check();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });
  return page.url().replace(/\/$/, "").split("/").pop() as string;
}

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("a second event type makes the question appear, and a party has guests and no packing", async ({ page }) => {
  await page.goto("/start");
  // The kind is an advanced choice now, so its field is inside the disclosure.
  await moreOptions(page);

  // The field this task brought into existence. With one type registered the form said what you
  // would get instead; there are four now — a party, a BBQ beside it, the trip, and the visit — and a
  // dropdown with one option was the thing being avoided. (The BBQ is driven in bbq.spec.ts and the
  // visit in hosting.spec.ts; this test reads all four and goes on to be about the party.)
  const kindField = page.getByLabel("What kind of plan?");
  await expect(kindField).toBeVisible();
  await expect(kindField.locator("option")).toHaveText([
    "Travel — Days, places, what it costs and what to pack.",
    "Party — One day, what it costs, and who is invited.",
    "BBQ — One day, the shopping, the fire and who is doing what.",
    "Hosting — A friend comes to stay, and you have a week to fill.",
  ]);

  const id = await startParty(page, "Gran's 80th");

  // The tabs the event came back with, read off the nav in order: the module's three pages, its own
  // fourth, and then the page every event has. No Days page: it was folded into the plan.
  await expect(TABS(page)).toHaveText(["Overview", "Plan", "Guests", "People", "Budget", "Share"]);

  // NO PACKING — the absence that is the point. Not hidden, not empty: not a page this event has.
  await expect(NAV(page).getByRole("link", { name: "Packing" })).toHaveCount(0);

  // And the party's own page is there and is a page, not a link to nothing.
  await page.goto(`/e/${id}/guests`);
  await expect(page.getByRole("heading", { name: "The guests" })).toBeVisible();

  // Travel still has its packing list, so this is the module deciding rather than the page going.
  await page.goto("/e/22222222-2222-4222-8222-222222222222");
  await expect(NAV(page).getByRole("link", { name: "Packing" })).toHaveCount(1);
  await expect(NAV(page).getByRole("link", { name: "Guests" })).toHaveCount(0);
});

test("adding a guest and answering moves the counts a host reads", async ({ page }) => {
  const id = await startParty(page, "Gran's 80th");
  await page.goto(`/e/${id}/guests`);

  // An empty list is all three numbers at nothing, and says so rather than showing a blank.
  await expect(count(page, "coming")).toHaveText("0");
  await expect(count(page, "waiting")).toHaveText("0");
  await expect(count(page, "heads")).toHaveText("0");

  // A guest, by the ordinary route: add a row, fill it in, save the row.
  await page.getByRole("button", { name: "Add a guest" }).click();
  await expect(page.getByLabel("Guest 1, name")).toBeVisible();
  await page.getByLabel("Guest 1, name").fill("Susan");
  await page.getByLabel("Guest 1, RSVP").selectOption("yes");
  // The row is addressed by the name the page drew it with, which is the placeholder until this save.
  await page.locator('[data-guest="Guest 1"]').getByRole("button", { name: "Save", exact: true }).click();

  await expect(guestRow(page, "Susan")).toBeVisible();
  await expect(count(page, "coming")).toHaveText("1");
  await expect(count(page, "waiting")).toHaveText("0");
  await expect(count(page, "heads")).toHaveText("1");

  // Plus-ones are heads rather than guests: one name, two more people to cook for.
  await page.getByLabel("Susan, plus-ones").fill("2");
  await guestRow(page, "Susan").getByRole("button", { name: "Save", exact: true }).click();

  await expect(count(page, "coming")).toHaveText("1");
  await expect(count(page, "heads")).toHaveText("3");

  // And a second guest who has not answered yet: invited, waiting, and NOT catered for.
  await page.getByRole("button", { name: "Add a guest" }).click();
  await page.getByLabel("Guest 2, name").fill("Ben");
  await page.getByLabel("Guest 2, plus-ones").fill("3");
  await page.locator('[data-guest="Guest 2"]').getByRole("button", { name: "Save", exact: true }).click();

  await expect(guestRow(page, "Ben")).toBeVisible();
  await expect(count(page, "coming")).toHaveText("1");
  await expect(count(page, "waiting")).toHaveText("1");
  // Two guests are on the list and five people would come if everybody said yes. The number a
  // caterer is given is three, because somebody who has not answered is not a commitment.
  await expect(count(page, "heads")).toHaveText("3");

  // Taking somebody off moves the numbers back, and the row goes with them.
  await guestRow(page, "Ben").getByRole("button", { name: "Take Ben off the guest list" }).click();
  await expect(guestRow(page, "Ben")).toHaveCount(0);
  await expect(count(page, "coming")).toHaveText("1");
  await expect(count(page, "waiting")).toHaveText("0");
  await expect(count(page, "heads")).toHaveText("3");
});

test("the invitations can be sent, and a guest with no address is counted rather than failing it", async ({ page }) => {
  const id = await startParty(page, "Gran's 80th");
  await page.goto(`/e/${id}/guests`);

  // One guest with an address, one with only a name — which is how a real list looks.
  await page.getByRole("button", { name: "Add a guest" }).click();
  await page.getByLabel("Guest 1, name").fill("Susan");
  await page.getByLabel("Guest 1, email").fill("susan@example.com");
  await page.locator('[data-guest="Guest 1"]').getByRole("button", { name: "Save", exact: true }).click();
  await expect(guestRow(page, "Susan")).toBeVisible();

  await page.getByRole("button", { name: "Add a guest" }).click();
  await page.getByLabel("Guest 2, name").fill("Ben");
  await page.locator('[data-guest="Guest 2"]').getByRole("button", { name: "Save", exact: true }).click();
  await expect(guestRow(page, "Ben")).toBeVisible();

  await page.getByRole("button", { name: "Send to everybody with an address" }).click();

  // The dev outbox answers "sent"; the page reports what it did rather than assuming.
  const said = page.locator("[data-guests-sent]");
  await expect(said).toContainText("1 invitation sent");
  await expect(said).toContainText("1 had no address");
});

test("the guest list fits a phone", async ({ page }) => {
  // The row is a seven-column grid with a ~720px minimum, and for a while there was no collapse rule
  // at all — the comment above the CSS claimed one. So this page scrolled sideways at 390px with both
  // of a row's buttons off the right edge, which is the worst possible thing to lose on a phone: the
  // buttons are how a guest gets saved and how they get taken off.
  const id = await startParty(page, "Gran's 80th");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/e/${id}/guests`);

  await page.getByRole("button", { name: "Add a guest" }).click();
  await page.getByLabel("Guest 1, name").fill("Susan");
  await page.locator('[data-guest="Guest 1"]').getByRole("button", { name: "Save", exact: true }).click();
  await expect(guestRow(page, "Susan")).toBeVisible();

  // Every row inside the window, and the page itself not scrolling sideways.
  const rows = page.locator(".pl-guest-row");
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i += 1) {
    const box = await rows.nth(i).boundingBox();
    expect(box?.width ?? 0).toBeLessThanOrEqual(390);
  }
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(sideways).toBeLessThanOrEqual(0);

  // And the row's own buttons are reachable, which is what the sideways scroll was hiding.
  await expect(guestRow(page, "Susan").getByRole("button", { name: "Save", exact: true })).toBeVisible();
});
