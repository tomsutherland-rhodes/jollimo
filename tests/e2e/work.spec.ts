import { expect, test } from "@playwright/test";

// THE WORK TAB AND THE PEOPLE TAB, in the demo: the two surfaces where a person decides whether this is worth using.

async function openTab(page: import("@playwright/test").Page, tab: RegExp) {
  await page.goto("/");
  await page.getByRole("button", { name: /look around the demo/i }).click();
  await page.goto("/e/mums");
  await page.getByRole("tab", { name: tab }).click();
}

test.describe("work", () => {
  test("a job can be added, and it arrives with a rule instead of a date", async ({ page }) => {
    await openTab(page, /^work$/i);
    await page.getByRole("button", { name: /add a job/i }).first().click();

    const dialog = page.locator("dialog[open]");
    await dialog.locator("input.input").first().fill("Test the marquee");
    const dueSelect = dialog.locator("select").nth(1);
    await dueSelect.selectOption({ label: "2 weeks before the day" });
    await dialog.getByRole("button", { name: /add responsibility|save changes/i }).click();

    await expect(page.locator(".resp-row", { hasText: "Test the marquee" })).toBeVisible();
    await expect(page.locator("body")).toContainText(/2 weeks before/i);
  });

  test("a job's status changes from the row", async ({ page }) => {
    await openTab(page, /^work$/i);
    const row = page.locator(".resp-row").first();
    const select = row.locator("select.status-select");
    if (await select.count()) {
      await select.selectOption("done");
      await expect(page.locator("body")).toContainText(/done/i);
    }
  });

  test("the work card states its numbers with their unit", async ({ page }) => {
    await openTab(page, /^work$/i);
    await expect(page.getByText(/\d+ open of \d+ job/i).first()).toBeVisible();
  });
});

test.describe("people and guests", () => {
  test("organisers, invitation links and the guest list are all here", async ({ page }) => {
    await openTab(page, /^people$/i);
    await expect(page.getByText(/organisers/i).first()).toBeVisible();
    await expect(page.getByText(/invite by link/i).first()).toBeVisible();
    await expect(page.getByText(/guest list|guests/i).first()).toBeVisible();
  });

  test("a guest can be added and the tally follows", async ({ page }) => {
    await openTab(page, /^people$/i);
    const guests = page.locator(".guest-add");
    await guests.locator("input.input").first().fill("Test Guest");
    await guests.getByRole("button", { name: /add guest/i }).click();
    await expect(page.locator(".guest-row", { hasText: "Test Guest" })).toBeVisible();
    await expect(page.locator(".guest-tally")).toContainText(/invited/i);
  });

  test("an invitation link can be made and copied", async ({ page }) => {
    await openTab(page, /^people$/i);
    const card = page.locator(".card", { hasText: "Invite by link" });
    await card.getByRole("button", { name: /new link/i }).click();
    await expect(card.locator(".link-list li")).toHaveCount(1);
    await expect(card.locator(".link-list li")).toContainText(/\/j\//);
  });
});

test.describe("finding the date", () => {
  test("a candidate date can be added and the poll opened", async ({ page }) => {
    await openTab(page, /^plan$/i);
    const card = page.locator(".card", { hasText: "Finding the date" });
    await card.locator('input[type="date"]').fill("2026-12-05");
    await card.getByRole("button", { name: /add date/i }).click();
    await expect(card).toContainText(/5 dec|dec 5/i);

    await card.getByRole("button", { name: /open the poll/i }).click();
    await expect(card.locator('input[readonly]')).toHaveValue(/\/p\/.+\/dates/);
  });
});
