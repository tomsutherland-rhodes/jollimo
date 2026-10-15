import { expect, test, type Page } from "@playwright/test";
import { reset } from "./board";

// The colour switch, which had no test until it broke.
//
// It offers three answers - Light, Dark, and Auto - and the whole mechanism is one attribute on <html>
// plus a color-scheme, with every colour written as light-dark(light, dark) so one palette serves both.
// That design has exactly one failure mode, and it is the one nobody sees on their own machine: a rule
// that hard-codes a colour instead of asking light-dark() for it stops following the switch, and it
// only shows up for somebody whose SYSTEM is dark and who asks for light. Which is why these tests set
// the media first and then press the buttons.
//
// What is asserted is the effect rather than the mechanism: the colour the page is actually painted,
// read off the document element. A test that read data-theme="light" would have passed while the page
// was charcoal.

/** The colour the browser actually paints behind everything. */
const paper = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

/** What the browser thinks it is drawing for this element, which is what light-dark() reads. */
const scheme = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

const WHITE = "rgb(255, 255, 255)";
const CHARCOAL = "rgb(43, 43, 43)";

test.describe("a machine that is set to dark", () => {
  test("Light is light when somebody asks for light", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await reset(page);
    await page.goto("/events");

    // It arrives dark, because that is what the machine says.
    expect(await paper(page)).toBe(CHARCOAL);

    await page.getByRole("button", { name: "Light" }).click();

    expect(await scheme(page)).toBe("light");
    expect(await paper(page)).toBe(WHITE);
  });

  test("the choice survives a reload, and it is the stored one that wins", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await reset(page);
    await page.goto("/events");
    await page.getByRole("button", { name: "Light" }).click();
    await page.reload();

    expect(await paper(page)).toBe(WHITE);
  });

  test("Auto goes back to the machine", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await reset(page);
    await page.goto("/events");
    await page.getByRole("button", { name: "Light" }).click();
    expect(await paper(page)).toBe(WHITE);

    await page.getByRole("button", { name: "Auto" }).click();
    expect(await paper(page)).toBe(CHARCOAL);
  });
});

test.describe("a machine that is set to light", () => {
  test("Dark is dark when somebody asks for dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await reset(page);
    await page.goto("/events");

    expect(await paper(page)).toBe(WHITE);

    await page.getByRole("button", { name: "Dark" }).click();

    expect(await scheme(page)).toBe("dark");
    expect(await paper(page)).toBe(CHARCOAL);
  });

  test("the page is readable after the switch, not just repainted", async ({ page }) => {
    // The failure that hides behind a wrong background: white text left on a white page. The heading
    // is ink, and ink has to be dark when the paper is white.
    await page.emulateMedia({ colorScheme: "dark" });
    await reset(page);
    await page.goto("/events");
    await page.getByRole("button", { name: "Light" }).click();

    const ink = await page.locator("h1").first().evaluate((el) => getComputedStyle(el).color);
    expect(ink).toBe("rgb(20, 20, 20)");
  });
});
