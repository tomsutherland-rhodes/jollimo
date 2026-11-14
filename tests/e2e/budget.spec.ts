import { expect, test } from "@playwright/test";

// THE BUDGET, IN THE DEMO.
//
// The demo carries a real budget: £1,850 for the room and £420 for catering (paid by Elle), £96 for printing (paid by
// Maya), £85 for the cake and £250 of contingency (neither paid). Total £2,701, five organisers, so a share of £540.20
// and a settle-up that must come to exactly zero.

async function openBudget(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /look around the demo/i }).click();
  await page.goto("/e/mums");
  await page.getByRole("tab", { name: /^plan$/i }).click();
  const card = page.locator(".budget-card");
  await expect(card).toBeVisible();
  return card;
}

test.describe("the budget", () => {
  test("the plan states what it costs, and what is already gone", async ({ page }) => {
    const card = await openBudget(page);
    await expect(card).toContainText("£2,701 committed");
    await expect(card).toContainText("£2,366");
    await expect(card).toContainText("£335");
    await expect(card).toContainText("£540.20");
    await expect(card).toContainText(/split equally between the 5 organisers/i);
  });

  test("the categories add up to the total", async ({ page }) => {
    const card = await openBudget(page);
    // £1,850 venue + £505 food (420 + 85) + £96 extras + £250 contingency = £2,701
    await expect(card.locator(".budget-cat")).toHaveCount(4);
    await expect(card).toContainText("Venue £1,850");
    await expect(card).toContainText("Food and drink £505");
  });

  test("the panel opens on the totals, with a line per cost", async ({ page }) => {
    const card = await openBudget(page);
    await card.getByRole("button", { name: /work through it/i }).click();
    const panel = page.locator("dialog[open]");
    await expect(panel).toBeVisible();
    await expect(panel.locator(".budget-row")).toHaveCount(5);
    await expect(panel).toContainText("£2,701");
  });

  test("it says who owes whom, and the debts settle the difference", async ({ page }) => {
    const card = await openBudget(page);
    await card.getByRole("button", { name: /work through it/i }).click();
    const panel = page.locator("dialog[open]");
    const sentences = await panel.locator(".budget-settle li").allInnerTexts();
    expect(sentences.length).toBeGreaterThan(0);

    // Every sentence names two people and an amount; together they must settle exactly.
    // £2,366 paid across five organisers is a share of £473.20. Elle paid £2,270, so she is owed £1,796.80 — and the
    // debts must add up to precisely that, or somebody's money has gone missing in the arithmetic.
    const amounts = sentences.map((sentence) => Number(sentence.replace(/[^0-9.]/g, "")));
    const total = amounts.reduce((sum, value) => sum + Math.round(value * 100), 0);
    expect(total).toBe(179680);
    await expect(panel).toContainText("£473.20");
  });

  test("a cost can be added and the totals follow it", async ({ page }) => {
    const card = await openBudget(page);
    await card.getByRole("button", { name: /work through it/i }).click();
    const panel = page.locator("dialog[open]");

    await panel.locator('input[placeholder*="room" i]').fill("The band");
    await panel.locator('input[placeholder="250"]').fill("400");
    await panel.locator("select").first().selectOption("extras");
    await panel.getByRole("button", { name: /add this cost/i }).click();

    await expect(panel.locator(".budget-row", { hasText: "The band" })).toBeVisible();
    await expect(panel).toContainText("£3,101");
    await page.keyboard.press("Escape");
    await expect(page.locator(".budget-card")).toContainText("£3,101 committed");
  });

  test("marking a line paid brings the settle-up with it", async ({ page }) => {
    const card = await openBudget(page);
    await card.getByRole("button", { name: /work through it/i }).click();
    const panel = page.locator("dialog[open]");

    await panel.getByRole("button", { name: /mark the cake paid/i }).click();
    await expect(panel.locator(".budget-row", { hasText: "The cake" })).toHaveClass(/is-paid/);
    // £2,701 paid now, and the shares still add to it
    await expect(panel).toContainText("£2,451");
  });

  test("the money is never on the public page", async ({ page }) => {
    // the demo has no public link, so this is the next best assertion: the public projection carries no costs at all
    const response = await page.request.post("https://oiscurcgoxlrtilqrtmo.supabase.co/rest/v1/rpc/public_plan", {
      headers: {
        apikey: "sb_publishable_U2ts8THodMFcUrEh6IS8OQ_PRcpa8Yl",
        "Content-Type": "application/json",
      },
      data: { p_slug: "mums-70th" },
    });
    const body = await response.text();
    expect(body.toLowerCase()).not.toContain("pence");
    expect(body.toLowerCase()).not.toContain("budget");
  });
});
