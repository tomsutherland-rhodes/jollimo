import { expect, test } from "@playwright/test";

// THE BUDGET, IN THE DEMO.
//
// The demo budget is a trip: £1,850 for the room and £420 for catering (paid by Elle, shared by all five), £96 for
// printing (paid by Maya, shared by all five), £85 for the cake and £250 of contingency (unpaid, shared by all five),
// £180 for Jon's flight (paid by Jon, shared by nobody but Jon) and £12 of tube tickets (paid by Ravi, shared by Ravi
// and Priya).
//
// That last pair is the point. £2,558 has been paid. Divided equally five ways that would be £511.60 each, which would
// charge Priya for Jon's flight and Ravi for a ticket he did not use. Divided by who each line is for, the balances are:
//
//     Elle  +£1,796.80     paid 2,270, owes 473.20
//     Maya     −£377.20     paid    96, owes 473.20
//     Jon     −£473.20     paid   180, owes 653.20  (flight: his own, net zero)
//     Ravi    −£467.20     paid    12, owes 479.20  (tube tickets split with Priya)
//     Priya   −£479.20     paid     0, owes 479.20
//
// and they add to zero, which is the only real test that the arithmetic is right.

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
    await expect(card).toContainText("£2,893 committed");
    await expect(card).toContainText("£2,558");
    await expect(card).toContainText("£335");
  });

  test("it says what this plan costs the person reading it", async ({ page }) => {
    const card = await openBudget(page);
    // Maya is looking: her share is 1/5 of the room, the catering, the printing, the cake and the contingency.
    await expect(card).toContainText("Your share");
    await expect(card).toContainText("£540.20");
    await expect(card).toContainText(/divided between the people it is for/i);
  });

  test("the categories add up to the total", async ({ page }) => {
    const card = await openBudget(page);
    await expect(card).toContainText("Venue £1,850");
    await expect(card).toContainText("Food and drink £505");
    await expect(card).toContainText("Travel £192");
  });

  test("a line says who it is for", async ({ page }) => {
    const card = await openBudget(page);
    await card.getByRole("button", { name: /work through it/i }).click();
    const panel = page.locator("dialog[open]");
    await expect(panel.locator(".budget-row", { hasText: "Jon's flight" })).toContainText(/only Jon/i);
    await expect(panel.locator(".budget-row", { hasText: "Tube tickets" })).toContainText(/Ravi.*Priya|Priya.*Ravi/);
    await expect(panel.locator(".budget-row", { hasText: "The room" })).toContainText(/everyone/i);
  });

  test("nobody is charged for somebody else's flight", async ({ page }) => {
    const card = await openBudget(page);
    await card.getByRole("button", { name: /work through it/i }).click();
    const panel = page.locator("dialog[open]");

    const sentences = await panel.locator(".budget-settle li").allInnerTexts();
    console.log("SETTLE:", JSON.stringify(sentences));
    const total = sentences
      .map((sentence) => Number(sentence.replace(/[^0-9.]/g, "")))
      .reduce((sum, value) => sum + Math.round(value * 100), 0);

    // Elle put in £2,270 and owes her own £473.20.
    expect(total).toBe(179680);
    // Priya owes more than Maya, because Priya took a tube ticket Maya did not.
    const priya = sentences.find((sentence) => sentence.includes("Priya")) ?? "";
    const maya = sentences.find((sentence) => sentence.includes("Maya")) ?? "";
    expect(priya).toContain("£479.20");
    expect(maya).toContain("£377.20");
  });

  test("a cost can be made for one person, and only they are charged", async ({ page }) => {
    const card = await openBudget(page);
    await card.getByRole("button", { name: /work through it/i }).click();
    const panel = page.locator("dialog[open]");

    await panel.locator('input[placeholder*="room" i]').fill("Priya's train");
    await panel.locator('input[placeholder="250"]').fill("60");
    await panel.getByRole("radio", { name: /just some of us/i }).check();
    await panel.getByRole("button", { name: /^Priya Rao$/ }).click();
    // Maya pays for Priya's train: a cost that is for one person and paid by another is exactly the case the equal split
    // could not represent.
    await panel.locator("select").nth(1).selectOption("paid");
    await panel.locator("select").nth(2).selectOption({ label: "Maya Chen" });
    await panel.getByRole("button", { name: /add this cost/i }).click();

    const row = panel.locator(".budget-row", { hasText: "Priya's train" });
    await expect(row).toContainText(/only Priya/i);
    await expect(panel).toContainText("£2,953");

    // Priya now owes the £60 as well as her share; Maya is owed it. Nobody else's share has moved, which is the whole
    // point: a flight for one person does not become a cost for three.
    const sentences = await panel.locator(".budget-settle li").allInnerTexts();
    const amountFor = (name: string) =>
      sentences
        .filter((sentence) => sentence.startsWith(name))
        .map((sentence) => Number(sentence.replace(/[^0-9.]/g, "")))
        .reduce((sum, value) => sum + Math.round(value * 100), 0);

    // Priya's debt rises by the £60; Maya, who paid it, is owed £60 less. Elle's position is untouched — the money moved
    // between the two of them and the third person's share did not move a penny, which is exactly what the equal split
    // could never express.
    expect(amountFor("Priya")).toBe(53920);
    expect(amountFor("Maya")).toBe(37720 - 6000);
    expect(amountFor("Jon")).toBe(47320);

    // and the ledger still balances: what the debtors owe is what the creditor is owed.
    const total = sentences
      .map((sentence) => Number(sentence.replace(/[^0-9.]/g, "")))
      .reduce((sum, value) => sum + Math.round(value * 100), 0);
    expect(total).toBe(179680);
  });

  test("marking a line paid brings the settle-up with it", async ({ page }) => {
    const card = await openBudget(page);
    await card.getByRole("button", { name: /work through it/i }).click();
    const panel = page.locator("dialog[open]");

    await panel.getByRole("button", { name: /mark the cake paid/i }).click();
    await expect(panel.locator(".budget-row", { hasText: "The cake" })).toHaveClass(/is-paid/);
    await expect(panel).toContainText("£2,643");
  });

  test("the money is never on the public page", async ({ page }) => {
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
