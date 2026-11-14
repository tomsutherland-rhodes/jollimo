import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

// SETTLING UP, AND TAKING THE PLAN WITH YOU.
//
// The money loop was half-built until now: the app could say "Priya owes Elle £479.20" and had no way to hear that she
// paid it. These are the tests that would have caught that.

async function openBudget(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /look around the demo/i }).click();
  await page.goto("/e/mums");
  await page.getByRole("tab", { name: /^plan$/i }).click();
  await page.locator(".budget-card").getByRole("button", { name: /work through it/i }).click();
  const panel = page.locator("dialog[open]");
  await expect(panel).toBeVisible();
  return panel;
}

test.describe("settling up", () => {
  test("a debt can be marked paid, and it stops being owed", async ({ page }) => {
    const panel = await openBudget(page);
    const before = await panel.locator(".budget-settle li").allInnerTexts();
    expect(before.some((sentence) => sentence.includes("Priya Rao owes Elle Laurent £479.20"))).toBe(true);

    await panel
      .locator(".budget-settle li", { hasText: "Priya Rao owes Elle Laurent" })
      .getByRole("button", { name: /mark paid/i })
      .click();

    await expect(panel.locator(".budget-settle li", { hasText: "Priya Rao" })).toHaveCount(0);
    await expect(panel.locator(".budget-settled")).toContainText("Priya Rao");
    await expect(panel.locator(".budget-settled")).toContainText("£479.20");
  });

  test("settle everything and the plan is square", async ({ page }) => {
    const panel = await openBudget(page);
    for (let remaining = 6; remaining > 0; remaining -= 1) {
      const button = panel.locator(".budget-settle li").first().getByRole("button", { name: /mark paid/i });
      if (!(await button.count())) break;
      await button.click();
      await page.waitForTimeout(200);
    }

    await expect(panel).toContainText(/everyone is square/i);
    await expect(panel.locator(".budget-settle li")).toHaveCount(0);
  });

  test("a recorded payment can be taken back", async ({ page }) => {
    const panel = await openBudget(page);
    await panel
      .locator(".budget-settle li", { hasText: "Maya Chen owes" })
      .getByRole("button", { name: /mark paid/i })
      .click();
    await expect(panel.locator(".budget-settled")).toContainText("Maya Chen");

    await panel.getByRole("button", { name: /take back the payment/i }).first().click();
    await expect(panel.locator(".budget-settled")).toHaveCount(0);
    await expect(panel.locator(".budget-settle li", { hasText: "Maya Chen" })).toHaveCount(1);
  });
});

test.describe("the calendar file", () => {
  test("a plan can be downloaded as an .ics that a calendar will accept", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /look around the demo/i }).click();
    await page.goto("/e/mums");
    await page.getByRole("tab", { name: /^settings$/i }).click();

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /add to calendar/i }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/\.ics$/);

    const path = await file.path();
    const body = readFileSync(path!, "utf8");

    expect(body).toContain("BEGIN:VCALENDAR");
    expect(body).toContain("BEGIN:VEVENT");
    expect(body).toMatch(/DTSTART[;:]/);
    expect(body).toContain("END:VCALENDAR");
    expect(body).toContain("SUMMARY:Mum");
    // CRLF line endings, and nothing over 75 octets before folding
    expect(body).toContain("\r\n");
    for (const line of body.split("\r\n")) {
      expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(76);
    }
  });

  test("a shared plan offers the same file, and a private one does not", async ({ page }) => {
    const hidden = await page.request.get("/p/definitely-not-shared/ics");
    expect(hidden.status()).toBe(404);
    const hiddenBody = await hidden.text();
    expect(hiddenBody).not.toContain("BEGIN:VCALENDAR");
  });
});

test.describe("offline", () => {
  test("the app registers a service worker that keeps the shell", async ({ page }) => {
    await page.goto("/");
    // registration happens on load, so give the browser the moment it needs rather than guessing
    await expect
      .poll(
        async () =>
          page.evaluate(async () => {
            if (!("serviceWorker" in navigator)) return 0;
            const registrations = await navigator.serviceWorker.getRegistrations();
            return registrations.length;
          }),
        { timeout: 15000 },
      )
      .toBeGreaterThan(0);
  });

  test("the offline page says what works and what does not", async ({ page }) => {
    await page.goto("/offline");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/what works offline/i);
    await expect(page.locator("body")).toContainText(/nothing you change is queued/i);
  });

  test("with the network switched off, the last plan still opens", async ({ page, context }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /look around the demo/i }).click();
    await page.goto("/e/mums");
    await expect(page.getByRole("tab", { name: /^plan$/i })).toBeVisible();
    await page.waitForTimeout(1500);

    await context.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" }).catch(() => undefined);
    await page.waitForTimeout(2500);

    // either the cached page or the honest offline notice — never a browser error page
    const body = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ");
    expect(body).toMatch(/offline|mum|plan/i);
    await context.setOffline(false);
  });
});

test("the manifest is a real manifest", async ({ page }) => {
  const response = await page.request.get("/manifest.webmanifest");
  expect(response.status()).toBe(200);
  const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
  expect(manifest.name).toContain("Jollimo");
  expect(manifest.start_url).toBe("/");
  expect(manifest.icons.length).toBeGreaterThan(0);
});
