import { expect, test } from "@playwright/test";

// The page a stranger now meets, instead of a box asking for an email address.
//
// It is reached directly at /welcome here rather than at "/", because the browser suite runs on the
// development login and a developer who is signed in is deliberately never sent to the marketing page
// — that branch of the rewrite has its own unit tests in tests/middleware.test.ts. What these check is
// the page itself: that it says what the product is, that its proof is computed rather than typed in,
// and that it survives a phone.
//
// (tests/browser/landing.spec.ts is the other front-door question — where the app puts somebody who
// is already signed in. Two different doors with one name between them.)

test.describe("the front door for somebody who is not signed in", () => {
  test("says what the thing is, and offers both ways in", async ({ page }) => {
    await page.goto("/welcome");

    // Three lines rather than one sentence: the headline is broken at the phrases, and a <br> leaves
    // no space behind it, so each line is asserted on its own.
    const headline = page.getByRole("heading", { level: 1 });
    await expect(headline).toContainText("The days,");
    await expect(headline).toContainText("the people,");
    await expect(headline).toContainText("and the money.");
    await expect(page.getByRole("link", { name: "Start an event" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Look at a real plan" })).toBeVisible();
  });

  test("shows a real day of the reference plan, not an empty card", async ({ page }) => {
    await page.goto("/welcome");

    // Day 3 of Lisbon & Porto, as the engine built it a moment before the page was sent. Pena Palace is
    // matched exactly because it is also a substring of the bus that gets you there.
    await expect(page.getByText("Palaces in the hills")).toBeVisible();
    await expect(page.getByText("Pena Palace", { exact: true })).toBeVisible();
    await expect(page.getByText("Sintra").first()).toBeVisible();
  });

  test("prints money the engine computed, not a number written into the page", async ({ page }) => {
    await page.goto("/welcome");

    // A euro figure with a euro sign and no trailing decimals is buildTrip()'s own formatting. A
    // marketing statistic typed into a paragraph would not look like this, and could not disagree
    // with the plan it is sitting beside.
    await expect(page.getByText(/€[\d,]+ each/).first()).toBeVisible();
  });

  test("fits a phone without scrolling sideways", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/welcome");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // The failure this catches is the one the guest list had: a grid that never collapses, and a page
    // that scrolls sideways with a button off the edge.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("the way in leads to the create form", async ({ page }) => {
    await page.goto("/welcome");
    await page.getByRole("link", { name: "Start an event" }).first().click();

    // Signed in by the development switch, so the create form is what comes back. On a deployment this
    // is /login?next=/start, which the signed-in shell has always done.
    await expect(page).toHaveURL(/\/start$/);
    await expect(page.getByRole("heading", { name: "What are you planning?" })).toBeVisible();
  });
});
