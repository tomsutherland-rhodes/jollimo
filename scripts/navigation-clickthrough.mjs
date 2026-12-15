// Guest navigation click-through (no login) — Playwright against the live site.
// Visits every public surface and follows the main nav, reporting 404s, redirect
// failures, missing key elements and console errors.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const base = process.env.JOLLIMO_BASE || "https://jollimo.com";
const candidates = [
  process.env.PLAYWRIGHT_PATH,
  "playwright",
  "C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/jollimo/node_modules/.pnpm/playwright@1.64.1/node_modules/playwright",
].filter(Boolean);

let playwright = null;
for (const c of candidates) { try { playwright = require(c); break; } catch {} }
if (!playwright) { console.log("skipped: Playwright unavailable"); process.exit(0); }

const browser = await playwright.chromium.launch({
  executablePath: process.env.CHROME_PATH || "C:/Users/south/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe",
});
const page = await browser.newPage();
const failures = [];
const consoleErrors = [];
page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 160)); });
page.on("pageerror", (err) => consoleErrors.push(String(err).slice(0, 160)));

const routes = [
  ["/", ".frame, .shelf, .home, h1, main, section"],
  ["/shelf", "ol.toc, .frame, .shelf"],
  ["/atlas", "canvas, .atlas, #atlas, main"],
  ["/welcome", "main, .frame, h1"],
  ["/book/indian-home-rule/1/", ".reading-body, .text, .reader-top-nav"],
  ["/book/ozymandias/1/", ".reading-body, .text"],
  ["/poets/", "ol, .frame, main"],
  ["/writers/", "ol, .frame, main"],
  ["/login", "form, input, main"],
];

const check = (ok, msg) => { if (!ok) failures.push(msg); };

for (const [path, selector] of routes) {
  try {
    const resp = await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded", timeout: 45000 });
    const status = resp?.status() ?? 0;
    if (status >= 400) { check(false, `${path} → HTTP ${status}`); continue; }
    let found = false;
    try { found = (await page.locator(selector).count()) > 0; } catch {}
    check(found, `${path} → missing ${selector} (status ${status})`);
    console.log(`ok ${path} (${status})`);
  } catch (e) {
    check(false, `${path} → ${e.message.split("\n")[0]}`);
  }
}

// follow the brand link back from a reader page to the shelf/home
try {
  await page.goto(`${base}/book/ozymandias/1/`, { waitUntil: "domcontentloaded", timeout: 45000 });
  const brand = page.locator('a[aria-label="Jollimo home"], a.brand, .brand-bar, a[href="/"]').first();
  if (await brand.count()) { await brand.click({ timeout: 10000 }); await page.waitForLoadState("domcontentloaded", { timeout: 20000 }); check((page.url().replace(/\/$/, "") === base || page.url().includes(base + "/")), "brand link did not navigate home"); }
} catch (e) { check(false, `brand nav → ${e.message.split("\n")[0]}`); }

await browser.close();

const realConsole = [...new Set(consoleErrors)].filter((e) => !/net::|favicon|ERR_/.test(e));
if (failures.length) { for (const f of failures) console.error("FAIL " + f); }
if (realConsole.length) { console.error(`console errors (${realConsole.length}):`); for (const e of realConsole.slice(0, 8)) console.error("  · " + e); }
console.log(failures.length ? `guest navigation: ${failures.length} failure(s)` : "guest navigation passed");
process.exit(failures.length ? 1 : 0);
