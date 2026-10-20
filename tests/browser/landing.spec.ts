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
  await expect(page.getByRole("heading", { name: "What are you planning?" })).toBeVisible();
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
  // anything is typed rather than discovered at the end. The explanation itself is behind More options.
  const fee = page.locator("[data-fee]");
  await expect(fee).toHaveAttribute("data-fee", "paid");
  await expect(fee).toContainText("This one is");
  await expect(fee).toContainText("paid before you start");

  // And it does not pretend to have charged: there is no payment provider on this deployment, so the page
  // says the event will be created unbilled. A gate that refused without a way to pay would lock an
  // account out of its own product, which is worse than an unbilled event.
  await expect(fee).toContainText("nothing will be charged");
});

test("the create form changes shape with what is being made", async ({ page }) => {
  await page.goto("/start");

  // THE FIRST GLANCE IS A NAME AND A START DATE. Everything that shapes the form — the kind, who it is
  // for, how many, the last day, the ticket questions — is inside one disclosure, closed to begin with.
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  await expect(page.getByLabel("When does it start?")).toBeVisible();
  await expect(page.locator("#module")).toBeHidden();
  await expect(page.locator("#headcount")).toBeHidden();
  await expect(page.locator('input[name="audience"][value="us"]')).toBeHidden();
  await expect(page.locator("#endDate")).toBeHidden();

  await page.locator(".advanced-options > summary").click();
  await expect(page.getByLabel("What kind of plan?")).toBeVisible();
  await expect(page.locator("#headcount")).toBeVisible();
  await expect(page.locator('input[name="audience"][value="us"]')).toBeVisible();
  // Travel is first in the registry and spans, so its last day is offered.
  await expect(page.locator("#endDate")).toBeVisible();

  // A VISIT "FOR US" IS COSTS SPLIT BETWEEN FRIENDS. No seating, no handling fee, and not even the
  // question — a type that never sells does not offer to.
  await expect(page.locator(".ticket-fields")).toBeHidden();
  await expect(page.locator(".ticket-ask")).toBeHidden();

  // Choose the party: the gentle question appears, the switches still do not, and the last day goes —
  // a party is a day, and a form that asked for a range would be promising what the seed cannot fill.
  await page.locator("#module").selectOption("party");
  await expect(page.locator(".ticket-ask")).toBeVisible();
  await expect(page.locator(".ticket-fields")).toBeHidden();
  await expect(page.locator("#endDate")).toBeHidden();

  // Answer yes, and there they are — with the fee's own words, said before the switch is flipped.
  await page.locator("#tickets").check();
  await expect(page.locator(".ticket-fields")).toBeVisible();
  await expect(page.locator("body")).toContainText("comes out of what you receive");

  // Untick it and choose "for other people": tickets belong to that event whatever the type, because the
  // money there is everybody's to collect.
  await page.locator("#tickets").uncheck();
  await page.locator('input[name="audience"][value="them"]').check();
  await expect(page.locator(".ticket-fields")).toBeVisible();
});

test("the second-event price is disclosed inside More options rather than interrupting the first glance", async ({ page }) => {
  await page.goto("/start");
  const fee = page.locator("[data-fee]");
  await expect(fee).toBeHidden();

  await page.locator(".advanced-options > summary").click();
  await expect(fee).toBeVisible();
  await expect(fee).toContainText("This one is");
  await expect(fee).toContainText("nothing will be charged");
});

test("a new event opens blank: its dates, and nothing invented in them", async ({ page }) => {
  await page.goto("/start");
  await page.locator("#name").fill("The quiet weekend");
  await page.locator("#date").fill("2026-11-14");
  await page.locator(".advanced-options > summary").click();
  await page.locator("#endDate").fill("2026-11-16");
  // The example box is left alone, on purpose: blank is what a new event is.
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });
  const id = page.url().replace(/\/$/, "").split("/").pop();

  await page.goto(`/e/${id}/board`);
  // Three days, because the dates said three...
  await expect(page.locator("#day-3")).toHaveCount(1);
  await expect(page.locator("#day-4")).toHaveCount(0);
  // ...and not one block on any of them.
  await expect(page.locator("#day-1 [data-block]")).toHaveCount(0);

  // The money page still knows what money is made of here: the categories are the TYPE's, not content.
  await page.goto(`/e/${id}/budget`);
  await expect(page.locator("body")).toContainText("Accommodation");
});

test("ticking the example fills the plan in", async ({ page }) => {
  // The other half of the choice, and the reason blank is a default rather than a removal: somebody
  // who wants to be shown what a plan looks like still gets one.
  await page.goto("/start");
  await page.locator("#name").fill("The loud weekend");
  await page.locator("#date").fill("2026-11-14");
  await page.locator(".advanced-options > summary").click();
  await page.locator("#endDate").fill("2026-11-15");
  await page.locator("#example").check();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });
  const id = page.url().replace(/\/$/, "").split("/").pop();

  await page.goto(`/e/${id}/board`);
  await expect(page.locator("#day-1 [data-block]").first()).toBeVisible();
});

test("a type that spans is asked for its last day, and a party is not", async ({ page }) => {
  await page.goto("/start");

  // Travel is first in the registry and spans, so the field is there before anything is chosen.
  await page.locator(".advanced-options > summary").click();
  await expect(page.locator("#endDate")).toBeVisible();

  // A party and a BBQ are a day: asking them for a last day would offer a range the seed cannot fill.
  await page.locator("#module").selectOption("party");
  await expect(page.locator("#endDate")).toBeHidden();

  await page.locator("#module").selectOption("hosting");
  await expect(page.locator("#endDate")).toBeVisible();
});

test("an event created with a last day is that long from the outset", async ({ page }) => {
  // The thing this replaces: an event was one day until somebody added the rest one at a time, which
  // is the wrong order for a weekend that is a weekend before it is anything else.
  await page.goto("/start");
  await page.locator("#name").fill("The long weekend");
  await page.locator("#date").fill("2026-11-14");
  await page.locator(".advanced-options > summary").click();
  await page.locator("#endDate").fill("2026-11-17");
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });
  const id = page.url().replace(/\/$/, "").split("/").pop();
  await page.goto(`/e/${id}/board`);

  // Four days on the plan, and no fifth.
  await expect(page.locator("#day-4")).toHaveCount(1);
  await expect(page.locator("#day-5")).toHaveCount(0);
});

test("the kind moves the scale hint, and the first glance stays above it", async ({ page }) => {
  await page.goto("/start");
  await page.getByText("More options", { exact: true }).click();

  // A visit is two or three people; a party is twenty to a hundred. One line, not a placeholder that cannot
  // change without a script.
  await expect(page.locator('.kind-hint[data-kind="travel"]')).toBeVisible();
  await expect(page.locator('.kind-hint[data-kind="party"]')).toBeHidden();

  await page.locator("#module").selectOption("party");
  await expect(page.locator('.kind-hint[data-kind="party"]')).toBeVisible();
  await expect(page.locator('.kind-hint[data-kind="travel"]')).toBeHidden();

  // And the order is the one this screen decided: the name and the date first, the kind after them. It
  // used to be the other way round, and the reversal is the whole point of the simplification — a
  // first glance that opens with a question about product models is the question this page was told to
  // stop asking first.
  const order = await page.evaluate(() => {
    const kind = document.querySelector("#module");
    const name = document.querySelector("#name");
    if (!kind || !name) return "missing";
    return kind.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING ? "kind-first" : "name-first";
  });
  expect(order).toBe("name-first");
});
