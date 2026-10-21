import { expect, test, type Page } from "@playwright/test";
import { BOARD, PEOPLE, blockIn, openTile, perPerson, reset } from "./board";

// Who is looking after it.
//
// The board answers three questions about a block and they are all different: whether it is priced and
// who pays (the money), who is IN it (the scope), and who is DOING something about it — the owner. The
// last one is the newest and the only one that must never touch a figure, so the test that matters most
// here is the one that says the money does not move.

const card = (page: Page, label: string) => page.locator(`[data-block="${label}"]`);
const ownerHandle = (page: Page, label: string) => card(page, label).locator(".pl-block-owner > summary");
const YOU = (token: string) => `/you/${token}`;

test.beforeEach(async ({ page }) => {
  await reset(page);
  await page.goto(BOARD);
});

test("a block with nobody on it says so, and can be given an owner", async ({ page }) => {
  await expect(ownerHandle(page, "Wine tasting")).toHaveText("Nobody looking after it");
  await expect(page.getByText(/nobody looking after them yet/)).toBeVisible();

  await openTile(page, "Wine tasting");
  await ownerHandle(page, "Wine tasting").click();
  await card(page, "Wine tasting").locator('select[name="owner"]').selectOption({ label: "Sage" });
  await card(page, "Wine tasting").getByRole("button", { name: "Save" }).click();
  await page.waitForLoadState("load");

  await expect(ownerHandle(page, "Wine tasting")).toHaveText("Sage");
  // The plan changed, so a fresh load says the same thing.
  await page.reload();
  await expect(ownerHandle(page, "Wine tasting")).toHaveText("Sage");
});

test("giving somebody a job moves no money at all", async ({ page }) => {
  const before = await perPerson(page);

  await openTile(page, "Wine tasting");
  await ownerHandle(page, "Wine tasting").click();
  await card(page, "Wine tasting").locator('select[name="owner"]').selectOption({ label: "Dev" });
  await card(page, "Wine tasting").getByRole("button", { name: "Save" }).click();
  await page.waitForLoadState("load");

  // Every figure on the page is the same as it was: an owner is a pair of hands, not a payer. This is
  // the claim the form itself makes in words, so it is the one worth a test.
  expect(await perPerson(page)).toBe(before);
  await expect(ownerHandle(page, "Wine tasting")).toHaveText("Dev");
});

test("the person looking after it is told, on their own page", async ({ page }) => {
  // Sage's page is reached only by her link, which is exactly the person this has to work for.
  await openTile(page, "Wine tasting");
  await ownerHandle(page, "Wine tasting").click();
  await card(page, "Wine tasting").locator('select[name="owner"]').selectOption({ label: "Sage" });
  await card(page, "Wine tasting").getByRole("button", { name: "Save" }).click();
  await page.waitForLoadState("load");

  // Her press link is on the People page, which is where every person's link lives.
  await page.goto(PEOPLE);
  const row = page.locator('[data-person="Sage"]');
  await row.locator("summary", { hasText: "Their answer link" }).click();
  const link = (await row.locator("code").first().innerText()).trim();
  await page.goto(YOU(link.replace("/you/", "")));

  await expect(page.getByRole("heading", { name: "You're looking after one thing" })).toBeVisible();
  await expect(page.locator("#looking-after")).toContainText("Wine tasting");
});

test("a job can be taken off somebody again", async ({ page }) => {
  await openTile(page, "Wine tasting");
  await ownerHandle(page, "Wine tasting").click();
  await card(page, "Wine tasting").locator('select[name="owner"]').selectOption({ label: "Sage" });
  await card(page, "Wine tasting").getByRole("button", { name: "Save" }).click();
  await page.waitForLoadState("load");
  await expect(ownerHandle(page, "Wine tasting")).toHaveText("Sage");

  await openTile(page, "Wine tasting");
  await ownerHandle(page, "Wine tasting").click();
  await card(page, "Wine tasting").locator('select[name="owner"]').selectOption("");
  await card(page, "Wine tasting").getByRole("button", { name: "Save" }).click();
  await page.waitForLoadState("load");

  await expect(ownerHandle(page, "Wine tasting")).toHaveText("Nobody looking after it");
});

test("with JavaScript off, an owner can still be given", async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: "http://localhost:3210",
    viewport: { width: 1600, height: 1200 },
  });
  const page = await context.newPage();
  await page.goto(BOARD);

  await openTile(page, "Braai");
  await ownerHandle(page, "Braai").click();
  await card(page, "Braai").locator('select[name="owner"]').selectOption({ label: "Ada" });
  await card(page, "Braai").getByRole("button", { name: "Save" }).click();

  await expect(ownerHandle(page, "Braai")).toHaveText("Ada");
  await context.close();
});

test("a day's card shows who has it, which is how a plan is read at a glance", async ({ page }) => {
  await openTile(page, "The long walk");
  await ownerHandle(page, "The long walk").click();
  await card(page, "The long walk").locator('select[name="owner"]').selectOption({ label: "Tom" });
  await card(page, "The long walk").getByRole("button", { name: "Save" }).click();
  await page.waitForLoadState("load");

  // The block is where it was — owning something does not move it — and it now names its owner.
  await expect(blockIn(page, 1, "morning", "The long walk")).toHaveCount(1);
  await expect(blockIn(page, 1, "morning", "The long walk")).toContainText("Tom");
});
