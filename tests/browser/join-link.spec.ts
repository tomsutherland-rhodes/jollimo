import { expect, test } from "@playwright/test";
import { BOARD, EVENT, reset } from "./board";

// The address that lets a co-organiser in, and where pressing it goes.
//
// It used to exist only inside the invitation email, so on a deployment with no mail configured there was
// no way to hand somebody access at all: the one thing an organiser needs was the one thing the page
// would not say. These tests follow the address the way a person does — copy it, open it — rather than
// reading a string that merely looks right.

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("the share page hands over an address you can send", async ({ page }) => {
  await page.goto(`/e/${EVENT}/share`);

  const shown = page.locator("[data-join-link]").first();
  await expect(shown).toBeVisible();
  const link = shown.getByRole("link");
  // The sign-in page, with this event as where to land.
  await expect(link).toHaveAttribute("href", /\/login\?next=/);
  await expect(link).toHaveAttribute("href", new RegExp(encodeURIComponent(`/e/${EVENT}`)));
});

test("the planners card on People says the same address", async ({ page }) => {
  await page.goto(`/e/${EVENT}/people?areas=1#planners`);

  const link = page.locator("[data-join-link]").first().getByRole("link");
  await expect(link).toBeVisible();
  const href = await link.getAttribute("href");
  expect(href).toContain("/login?next=");
  expect(href).toContain(encodeURIComponent(`/e/${EVENT}`));
});

test("pressing it lands on the event, not on a dead end", async ({ page }) => {
  await page.goto(`/e/${EVENT}/share`);
  const href = await page.locator("[data-join-link]").first().getByRole("link").getAttribute("href");
  expect(href).toBeTruthy();

  // It is a whole address — that is the point, it gets pasted into a message — so it is built from
  // appUrl(), which in this harness has no NEXT_PUBLIC_APP_URL and therefore falls back to port 3000.
  // The path is what carries the meaning; follow that, on this server.
  expect(href!).toMatch(/^https?:\/\//);
  const target = new URL(href!);
  expect(target.pathname).toBe("/login");
  expect(target.searchParams.get("next")).toBe(`/e/${EVENT}`);

  // Followed exactly as a stranger would: the sign-in page, which sends somebody already signed in
  // straight on to where the address pointed. `next` surviving that hop is the whole of the claim.
  await page.goto(`${target.pathname}${target.search}`);
  await expect(page).toHaveURL(new RegExp(`/e/${EVENT}$`));
  await expect(page.getByRole("heading", { name: "A weekend away" }).first()).toBeVisible();

  // And from there the plan is one press away, which is what "on the event" means.
  await page.goto(BOARD);
  await expect(page.getByRole("heading", { name: "Plan", exact: true })).toBeVisible();
});
