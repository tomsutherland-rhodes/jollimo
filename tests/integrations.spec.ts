import { test, expect } from "@playwright/test";

test("health reports the local demo when cloud keys are absent", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  expect(body.mode).toBe("local-demo");
  expect(body.region).toBe("sin1");
  expect(body.integrations).toEqual({ supabase: false, stripe: false, resend: false });
});

test("billing page is honest about the unconfigured Stripe state", async ({ page }) => {
  await page.goto("/billing");
  await expect(page.getByRole("heading", { name: "Free beta", exact: true })).toBeVisible();
  await expect(page.getByText("Not connected", { exact: true })).toBeVisible();
  await expect(page.getByText(/Stripe is not connected to this local build/i)).toBeVisible();
});

test("Stripe checkout is gated without keys", async ({ request }) => {
  const response = await request.post("/api/stripe/checkout");
  expect(response.status()).toBe(503);
  const body = await response.json();
  expect(body.error).toContain("Stripe is not configured");
});

test("sign-in and invitation pages explain the local demo", async ({ page }) => {
  await page.goto("/signin");
  await expect(page.getByRole("heading", { name: /Cloud sign-in is not configured/i })).toBeVisible();
  await page.goto("/invite/example-token");
  await expect(page.getByRole("heading", { name: /Cloud invites aren’t configured/i })).toBeVisible();
});

test("Resend invitations are gated without keys", async ({ request }) => {
  const response = await request.post("/api/invitations", {
    data: { eventId: "e", email: "a@example.com", roleId: "r" },
  });
  expect(response.status()).toBe(503);
  expect((await response.json()).error).toContain("Resend is not configured");
});

test("security headers are present", async ({ request }) => {
  const response = await request.get("/");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("DENY");
  expect(response.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

test("billing status is gated without Supabase", async ({ request }) => {
  const response = await request.get("/api/billing/status");
  expect(response.status()).toBe(503);
});
