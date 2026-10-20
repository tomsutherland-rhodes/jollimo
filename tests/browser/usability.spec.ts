import { expect, test } from "@playwright/test";
import { EVENT, reset } from "./board";

test("a new event overview gives one short next-step path", async ({ page }) => {
  await page.request.post("/api/dev/reset?empty=1");
  await page.goto("/start");
  await page.locator("#name").fill("The simple plan");
  await page.locator("#date").fill("2026-11-27");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/e\/[0-9a-f-]{36}/, { timeout: 20_000 });
  const id = page.url().replace(/\/$/, "").split("/").pop();
  await page.goto(`/e/${id}`);

  const steps = page.locator("[data-next-steps]");
  await expect(steps.getByRole("heading", { name: "Make your plan" })).toBeVisible();
  await expect(steps.getByRole("link", { name: "Add the first thing you will do" })).toBeVisible();
  await expect(steps.getByRole("link", { name: "Name the people coming" })).toBeVisible();
  await expect(steps.getByRole("link", { name: "See what it will cost" })).toBeVisible();
  await expect(steps.getByRole("link", { name: "Share it with someone" })).toBeVisible();
});

test("People explains who shares costs and keeps specialist controls optional", async ({ page }) => {
  await reset(page);
  await page.goto(`/e/${EVENT}/people`);

  await expect(page.getByText("Add the people sharing this event. Shared costs are split between them.")).toBeVisible();
  await expect(page.getByText("Who is looking after what?", { exact: true })).toBeVisible();
  await expect(page.getByText("Advanced people settings", { exact: true })).toBeVisible();
  const roles = page.locator("#roles");
  await expect(roles.locator(":scope > summary")).toBeVisible();
  await expect(roles.locator(":scope > div > ul")).toBeHidden();
});

test("Share gives one place to choose planning help or guest replies", async ({ page }) => {
  await reset(page);
  await page.goto(`/e/${EVENT}/share`);

  await expect(page.getByRole("heading", { name: "Share A weekend away" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Help plan" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Let someone read the plan" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the itinerary" })).toHaveAttribute("href", `/e/${EVENT}/itinerary`);
});

test("money controls describe the split in ordinary words", async ({ page }) => {
  await reset(page);
  await page.goto(`/e/${EVENT}/board`);
  const card = page.locator('[data-block="Lunch on the road"]');
  await card.locator(".pl-block-money > summary").click();
  await expect(card.locator(".pl-money-form").getByText("How to split it")).toBeVisible();
  await expect(card.locator(".pl-money-form select[name=\"basis\"]")).toContainText("Split this total between everyone");

  await page.goto(`/e/${EVENT}/budget`);
  await expect(page.getByText("Set a target or add estimates (optional)")).toBeVisible();
});
