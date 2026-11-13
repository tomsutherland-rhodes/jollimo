import { expect, test } from "@playwright/test";

// THE DEMO IS THE DOOR, AND THE DEMO IS WHAT HAS BROKEN BEFORE.
//
// Everything here runs without an account: land, look around, open a plan, use the five surfaces. If this file is green,
// a stranger can get in and do something.

test.describe("a stranger arrives", () => {
  test("the landing says what this is, and offers the demo first", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/plan anything/i);
    await expect(page.getByText(/a birthday, a trip, a wedding/i)).toBeVisible();
    await expect(page.getByText(/free while it is in beta/i)).toBeVisible();

    // the demo comes before the form, which was the whole point of rebuilding the front door
    const demo = page.getByRole("button", { name: /look around the demo/i });
    await expect(demo).toBeVisible();
    const demoBox = await demo.boundingBox();
    const emailBox = await page.getByLabel(/email/i).first().boundingBox();
    expect(demoBox!.y).toBeLessThan(emailBox!.y);
  });

  test("a wrong address says so, with the right status", async ({ page }) => {
    const response = await page.goto(`/definitely-not-a-page-${Date.now()}`);
    expect(response!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/isn’t here/i);
  });

  test("a private plan says it is private rather than pretending to be missing", async ({ page }) => {
    await page.goto("/p/christmas");
    await expect(page.locator("body")).toContainText(/isn’t shared|isn't shared/i);
  });

  test("an unknown RSVP token is refused politely", async ({ page }) => {
    await page.goto(`/r/11111111-2222-4333-8444-${String(Date.now()).slice(-12)}`);
    await expect(page.locator("body")).toContainText(/isn’t valid|isn't valid/i);
  });

  test("an unknown invitation link is refused politely", async ({ page }) => {
    await page.goto(`/j/11111111-2222-4333-8444-${String(Date.now()).slice(-12)}`);
    await expect(page.locator("body")).toContainText(/no longer works/i);
  });
});

test.describe("a stranger looks around", () => {
  test("the demo opens and the plans surface appears", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /look around the demo/i }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/everything you.re planning/i);
    await expect(page.locator(".cal-chip").first()).toBeVisible();
  });

  test("a plan has five sections, and each one opens", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /look around the demo/i }).click();
    await page.locator(".cal-chip").first().click();
    await page.waitForURL(/\/e\//);

    const tabs = page.getByRole("tab");
    await expect(tabs).toHaveCount(5);
    await expect(tabs).toHaveText([/plan/i, /work/i, /day/i, /people/i, /settings/i]);

    for (const name of [/work/i, /day/i, /people/i, /settings/i, /plan/i]) {
      await page.getByRole("tab", { name }).click();
      await expect(page.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
    }
  });

  test("the plan says where it is, and what is left", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /look around the demo/i }).click();
    await page.locator(".cal-chip").first().click();
    await page.waitForURL(/\/e\//);

    await expect(page.locator(".arc")).toBeVisible();
    await expect(page.locator(".arc-step")).toHaveCount(5);
    // every number carries its unit: "3 organisers (10 max)", never a bare "3 of 10"
    await expect(page.getByText(/organisers \(10 max\)|of 10 organisers/i).first()).toBeVisible();
  });
});
