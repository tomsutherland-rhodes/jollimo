import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const base = process.env.JOLLIMO_BASE || "https://jollimo.com";
const code = process.env.JOLLIMO_SMOKE_CODE || "";
const password = process.env.JOLLIMO_SMOKE_PASSWORD || "";
const candidates = [
  process.env.PLAYWRIGHT_PATH,
  "playwright",
  "C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/jollimo/node_modules/.pnpm/playwright@1.64.1/node_modules/playwright",
].filter(Boolean);

let playwright = null;
for (const candidate of candidates) {
  try {
    playwright = require(candidate);
    break;
  } catch {}
}
if (!playwright) {
  console.log("browser smoke skipped: Playwright is not available");
  process.exit(0);
}

const browser = await playwright.chromium.launch({
  executablePath: process.env.CHROME_PATH || "C:/Users/south/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe",
});
const context = await browser.newContext();
const page = await context.newPage();
const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};

try {
  await page.goto(`${base}/book/indian-home-rule/1/`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector(".reading-body .word", { timeout: 20000 });
  check((await page.locator(".reading-body .word").count()) > 100, "windowed reader did not hydrate words");
  await page.waitForSelector(".note-source-switch", { timeout: 20000 });
  check(await page.locator(".note-source-switch button").count() === 2, "Mine/Club switch missing");
  const printLink = page.locator(".reader-top-nav .reader-print-link");
  check(await printLink.count() === 1, "reader print link missing");
  check((await printLink.getAttribute("href"))?.startsWith("/print-edition?book="), "reader print link has the wrong target");

  const printResponse = await page.goto(`${base}/print-edition?book=indian-home-rule&unit=1`, { waitUntil: "domcontentloaded", timeout: 60000 });
  check([200, 303].includes(printResponse?.status()), "print edition route failed");

  if (code && password) {
    const login = await context.request.post(`${base}/login`, {
      form: { code, password },
      maxRedirects: 0,
      timeout: 60000,
    });
    check(login.status() === 303, `smoke login returned ${login.status()}`);
    const cookies = [];
    for (const part of (login.headers()["set-cookie"] || "").split(/,(?=[^;]+=)/)) {
      const pair = part.split(";")[0];
      const index = pair.indexOf("=");
      if (index > 0) cookies.push({ name: pair.slice(0, index), value: pair.slice(index + 1), domain: "jollimo.com", path: "/" });
    }
    await context.addCookies(cookies);
    await page.goto(`${base}/book/indian-home-rule/1/`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForSelector("#note-share-with-club", { timeout: 20000 });
    check((await page.locator("#note-share-with-club").isChecked()) === false, "share-with-club should default to private (unchecked)");
    await page.locator("button[data-note-source=mine]").dispatchEvent("click");
    check((await page.locator(".note-source-switch [aria-selected=true]").innerText()).includes("MINE"), "Mine toggle did not activate");
    check(await page.locator(".note-filter-bar [data-note-filter]").count() >= 2, "annotation filters missing");
    await page.locator(".note-filter-bar [data-note-filter=unread]").dispatchEvent("click");
    check((await page.locator(".note-filter-bar [data-note-filter=unread]").getAttribute("aria-pressed")) === "true", "unread filter did not activate");
    await page.locator(".note-filter-bar .note-mark-read").dispatchEvent("click");
    await page.goto(`${base}/print-edition?book=indian-home-rule&unit=all`, { waitUntil: "domcontentloaded", timeout: 60000 });
    check(await page.locator(".print-button").count() === 1, "whole-book print button missing");
    check((await page.locator(".print-sheet .print-book").count()) > 0, "whole-book cover missing");
  } else {
    console.log("signed-in smoke checks skipped: set JOLLIMO_SMOKE_CODE and JOLLIMO_SMOKE_PASSWORD");
  }
} catch (error) {
  failures.push(error.message);
} finally {
  await browser.close();
}

if (failures.length) {
  for (const failure of failures) console.error("FAIL " + failure);
  process.exit(1);
}
console.log("browser smoke passed");
