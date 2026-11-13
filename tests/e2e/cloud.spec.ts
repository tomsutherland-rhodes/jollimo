import { expect, test } from "@playwright/test";

// THE ONE THING THE DEMO CANNOT PROVE: that a signed-in person can still write.
//
// This exists because a change to the database's EXECUTE grants made creating a plan answer 403 for everybody, and the
// demo suite — which never touches the cloud — stayed green through it. A person found it instead.
//
// It needs an account, so it is skipped unless one is supplied:
//
//     E2E_EMAIL=you@example.com E2E_PASSWORD=… BASE_URL=https://jollimo.com pnpm test:e2e
//
// The plan it creates is named after the run and deleted at the end; if the run dies halfway, the leftover is obvious
// by name rather than anonymous.

const EMAIL = process.env.E2E_EMAIL;
const PASSWORD = process.env.E2E_PASSWORD;

test.describe("signed in, against the real database", () => {
  test.skip(!EMAIL || !PASSWORD, "set E2E_EMAIL and E2E_PASSWORD to run the cloud checks");

  test("sign in, create a plan, and its day opens", async ({ page }) => {
    const title = `E2E smoke ${new Date().toISOString().slice(0, 16)}`;

    await page.goto("/signin");
    await page.locator('input[type="email"]').fill(EMAIL!);
    await page.locator('input[type="password"]').fill(PASSWORD!);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });

    await page.getByRole("button", { name: /new plan/i }).first().click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await dialog.locator("input.input").first().fill(title);
    await dialog.getByRole("button", { name: /create plan/i }).click();

    // the assertion that matters: a signed-in person can write. A refusal here is a 403 the UI cannot explain.
    await page.waitForURL(/\/e\//, { timeout: 45_000 });
    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);

    await page.getByRole("tab", { name: /^day$/i }).click();
    await expect(page.locator(".day-grid")).toBeVisible();

    // clean up after ourselves, through the same door a person would use
    await page.getByRole("tab", { name: /^settings$/i }).click();
    const del = page.getByRole("button", { name: /delete this plan/i });
    if (await del.count()) {
      await del.click();
      const confirm = page.locator('input[name="confirm"], input[placeholder*="type" i]').last();
      if (await confirm.count()) await confirm.fill(title);
      const really = page.getByRole("button", { name: /^delete/i }).last();
      if (await really.count()) await really.click();
      await page.waitForTimeout(2000);
    }
  });
});
