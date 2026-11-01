import { test, expect } from "@playwright/test";

test("home renders seed plans and switches to the vertical list", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Everything you’re planning/i })).toBeVisible();
  await expect(page.locator(".cal-chip")).toHaveCount(2);
  await page.getByRole("button", { name: /^List/i }).click();
  await expect(page.locator(".list-row")).toHaveCount(5);
  await page.locator(".list-row").first().click();
  await expect(page.locator(".peek-title")).toContainText("Halloween drinks");
});

test("creates a date-range event and edits it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /New event/i }).first().click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Event title required").fill("Winter trip");
  await dialog.getByLabel("Location").fill("The Lakes");
  await dialog.getByRole("button", { name: "Date range" }).click();
  await dialog.getByLabel("Start date required").fill("2026-12-20");
  await dialog.getByLabel("End date required").fill("2026-12-23");
  await dialog.getByRole("button", { name: "Create event" }).click();
  await expect(page.locator("h1")).toContainText("Winter trip");
  await expect(page.locator(".event-meta")).toContainText("20–23 Dec 2026");
  await page.locator(".event-hero-actions").getByRole("button", { name: /Edit event/i }).click();
  const edit = page.locator("dialog[open]");
  await edit.getByLabel("Event title required").fill("Winter cabin trip");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("h1")).toContainText("Winter cabin trip");
});

test("invites a contributor and enforces their permissions", async ({ page }) => {
  await page.goto("/e/mums");
  await page.locator(".event-hero-actions").getByRole("button", { name: /Invite/i }).click();
  let dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Name required").fill("Kai Brooks");
  await dialog.getByLabel("Email required").fill("kai@example.com");
  await dialog.getByLabel("Role").selectOption({ label: "Guest list" });
  await dialog.getByRole("button", { name: "Add organiser" }).click();

  await page.getByRole("button", { name: /Profile menu/i }).click();
  await page.getByRole("menuitemradio", { name: /Kai Brooks/ }).click();

  await expect(page.locator(".event-hero-actions")).not.toContainText("Edit event");
  await expect(page.locator(".event-hero-actions")).not.toContainText("Invite");
  await page.getByRole("tab", { name: /Responsibilities/i }).click();
  await expect(page.getByText("Send the address")).toBeVisible();
  await expect(page.getByRole("button", { name: /Add responsibility/i })).toHaveCount(0);
});

test("creates a role and a responsibility", async ({ page }) => {
  await page.goto("/e/mums");
  await page.getByRole("tab", { name: /People & roles/i }).click();
  await page.getByRole("button", { name: /New role/i }).click();
  let dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Role name required").fill("Photo lead");
  await dialog.getByPlaceholder("What does this role own?").fill("Owns the old photos and the slideshow.");
  await dialog.getByLabel("Manage responsibilities").check();
  await dialog.getByRole("button", { name: "Create role" }).click();
  await expect(page.locator(".role-card", { hasText: "Photo lead" })).toBeVisible();

  await page.getByRole("tab", { name: /Responsibilities/i }).click();
  await page.getByRole("button", { name: /Add responsibility/i }).first().click();
  dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Title required").fill("Write the welcome note");
  await dialog.getByLabel("Due date").fill("2026-11-05");
  await dialog.getByRole("button", { name: "Add responsibility" }).click();
  await expect(page.getByText("Write the welcome note")).toBeVisible();
});

test("pending invitations can be revoked in the demo", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/e/friends");
  await page.getByRole("tab", { name: "People & roles" }).click();
  await expect(page.getByRole("heading", { name: /Waiting for a yes/i })).toBeVisible();
  await expect(page.getByText("alex@example.com")).toBeVisible();
  await page.getByRole("button", { name: "Revoke invitation for alex@example.com" }).click();
  await expect(page.getByText("alex@example.com")).toHaveCount(0);
});
