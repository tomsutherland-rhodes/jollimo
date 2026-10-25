import { expect, test } from "@playwright/test";
import { BOARD, PEOPLE, reset } from "./board";

// THE TALLY, THE RECEIPTS, AND THE FINISH LINE.
//
// The plan was a silent place: somebody pressed their link, the answer landed in the database, and nobody was
// told. Three surfaces now say the same three things — how many answers are outstanding, who gave one, and
// when there are none left — and they all read lib/planner/answers.ts, so they cannot disagree.
//
// The number counts PEOPLE, not blocks: the fixture's wine tasting is scoped to two of four, so it is two
// answers to go, and each press takes exactly one off.

/** The person's answer link, as the People page offers it. */
async function answerLink(page: import("@playwright/test").Page, name: string): Promise<string> {
  await page.goto(PEOPLE);
  const row = page.locator(`[data-person="${name}"]`);
  await row.locator("summary", { hasText: "Their answer link" }).click();
  return (await row.locator("code").first().innerText()).trim();
}

test.beforeEach(async ({ page }) => {
  await reset(page);
});

test("the plan says how many answers it is waiting on, in people not blocks", async ({ page }) => {
  await page.goto(BOARD);

  // The fixture scopes one block to two people, and nobody has answered it.
  const tally = page.locator("[data-left-to-decide]");
  await expect(tally).toHaveText("2");
  await expect(page.locator("[data-tally]")).toContainText("answers to go");
  // Nothing answered yet, so the feed says how to get one rather than showing an empty list.
  await expect(page.locator("[data-feed-empty]")).toBeVisible();
  await expect(page.locator("[data-answer-feed]")).toHaveCount(0);
});

test("answering takes exactly one off the tally, and lands in the feed as a receipt", async ({ page }) => {
  const link = await answerLink(page, "Sage");

  // Sage answers for herself: yes to the wine tasting.
  await page.goto(link);
  await page.locator("li", { hasText: "Wine tasting" }).first().getByRole("button", { name: /in/i }).first().click();
  await page.waitForLoadState("load");

  await page.goto(BOARD);
  await expect(page.locator("[data-left-to-decide]")).toHaveText("1");
  const receipt = page.locator("[data-answer-feed] [data-answer]").first();
  await expect(receipt).toContainText("Sage");
  await expect(receipt).toContainText("Wine tasting");
  await expect(receipt).toContainText("each");

  // And the second person's answer closes it: no questions left, so the plan says it is settled and stops
  // asking for anything.
  const tom = await answerLink(page, "Tom");
  await page.goto(tom);
  await page.locator("li", { hasText: "Wine tasting" }).first().getByRole("button", { name: /in/i }).first().click();
  await page.waitForLoadState("load");

  await page.goto(BOARD);
  await expect(page.locator("[data-left-to-decide]")).toHaveText("0");
  await expect(page.locator("[data-settled]")).toBeVisible();
  await expect(page.locator("[data-settled]")).toContainText("Everything is decided");
});

test("the roster says who is holding it up, on their own row", async ({ page }) => {
  await page.goto(PEOPLE);

  // The person with an unanswered block is named where their link is, because that is the row that fixes it.
  await expect(page.locator('[data-awaiting="p1"]')).toContainText("to answer");
  await expect(page.locator('[data-awaiting="p2"]')).toContainText("to answer");
  // And somebody who is on nothing outstanding is not nagged about it.
  await expect(page.locator('[data-awaiting="p3"]')).toHaveCount(0);
  await expect(page.locator('[data-awaiting="p4"]')).toHaveCount(0);
});

test("a proxy's answer is a receipt that says so", async ({ page }) => {
  const link = await answerLink(page, "Sage");
  await page.goto(`${link}?as=proxy`);
  await page.locator("li", { hasText: "Wine tasting" }).first().getByRole("button", { name: /in/i }).first().click();
  await page.waitForLoadState("load");

  await page.goto(BOARD);
  await expect(page.locator("[data-answer-feed]").first()).toContainText("answered for them");
});

test("the digest says it is switched off, rather than claiming a failure", async ({ request }) => {
  // No CRON_SECRET on this deployment, so the cron has nothing to do — and nothing to do is a 200. Answering
  // 401 made Vercel report a failed job every morning for a feature nobody had turned on; see lib/cron.ts.
  const response = await request.get("/api/cron/digest");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { ok: boolean; why: string };
  expect(body).toEqual({ ok: false, why: "not-configured" });
  // Still nothing sent, which is the part that matters: switched off must never mean "send to everybody".
});
