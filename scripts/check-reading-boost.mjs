#!/usr/bin/env node
// End-to-end Reading Boost QA. Drives the real DOM through every stage, checks
// refresh persistence, the mobile prompt sheet, reduced motion and the glow layer.
// Usage: JOLLIMO_BASE=https://jollimo.com node scripts/check-reading-boost.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const candidates = [
  process.env.PLAYWRIGHT_PATH,
  "playwright",
  "C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/poem-trial/node_modules/playwright",
].filter(Boolean);
let playwright = null;
for (const candidate of candidates) {
  try { playwright = require(candidate); break; } catch {}
}
if (!playwright) {
  console.error("Reading Boost QA needs Playwright. Set PLAYWRIGHT_PATH to an installed playwright module.");
  process.exit(1);
}

const base = (process.env.JOLLIMO_BASE || "https://jollimo.com").replace(/\/+$/, "");
const registry = JSON.parse(fs.readFileSync(resolve(ROOT, "games/registry.json"), "utf8"));
const browser = await playwright.chromium.launch();
const failures = [];
const results = [];
const check = (ok, message) => { if (!ok) failures.push(message); return ok; };
const waitReady = (page) => page.waitForFunction(() => window.__GA_READY__ === true, null, { timeout: 20000 });

async function loadGame(context, slug, suffix = "") {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}/games/${slug}/?overture=0${suffix}`, { waitUntil: "networkidle", timeout: 60000 });
  await waitReady(page);
  await page.waitForTimeout(350);
  return { page, errors };
}

try {
  // Every registered game must play by actual click to the reflection, resume
  // after a refresh, and restore a completed run without restarting.
  for (const game of registry) {
    const context = await browser.newContext({ viewport: { width: 1360, height: 950 } });
    const { page, errors } = await loadGame(context, game.book);
    console.log(`CHECK ${game.book}`);
    const stages = await page.evaluate(() => window.POEM_LAB_CONTENT.scenes.flatMap((scene, sceneIndex) => scene.stages.map((stage) => ({ ...stage, sceneIndex }))));
    const started = Date.now();
    let ok = check(stages.length === game.stages, `${game.book}: registry says ${game.stages} stages, content has ${stages.length}`);
    check((await page.evaluate(() => window.POEM_LAB_CONTENT.id)) === game.id, `${game.book}: content id mismatch`);
    ok = check((await page.locator(".reader-main.glow-in").count()) === 1, `${game.book}: reader main was never revealed`) && ok;
    for (let index = 0; ok && index < stages.length; index += 1) {
      console.log(`  stage ${index + 1}/${stages.length}`);
      const stage = stages[index];
      const target = stage.targetLineIds[0];
      const line = page.locator(`[data-ga-action="mark-${target}"]`);
      if (!await line.count()) { ok = check(false, `${game.book}: stage ${index + 1} target line is not in the scene`); break; }
      await line.click({ timeout: 5000 });
      await page.locator("#next-button").waitFor({ state: "visible", timeout: 5000 });
      if (index === 0) {
        // Reload at the most fragile boundary: after a correct line, before Next.
        await page.reload({ waitUntil: "networkidle" });
        await waitReady(page);
        await page.waitForTimeout(200);
        if (!check(await page.locator("#next-button").isVisible(), `${game.book}: reload lost the next-button state`)) { ok = false; break; }
        if (!check(await page.evaluate(() => window.__GA__.state().found.length === 1), `${game.book}: reload lost the found line`)) { ok = false; break; }
      }
      await page.locator("#next-button").click({ timeout: 5000 });
      if (index < stages.length - 1) {
        const nextSceneIndex = stages[index + 1].sceneIndex;
        if (nextSceneIndex !== stage.sceneIndex) {
          const nextUnit = nextSceneIndex + 1;
          await page.waitForURL((url) => url.pathname === `/book/${game.book}/${nextUnit}/` || url.pathname === `/book/${game.book}/${nextUnit}`, { timeout: 10000 });
          await waitReady(page);
          await page.waitForTimeout(150);
          ok = check((await page.evaluate(() => window.__GA__.state().stageIndex)) === index + 1, `${game.book}: next reader unit did not resume at stage ${index + 2}`);
        } else {
          await page.waitForFunction((i) => window.__GA__.status() === "won" || window.__GA__.state().stageIndex > i, index, { timeout: 5000 });
        }
      }
    }
    if (ok) {
      await page.waitForFunction(() => window.__GA__.status() === "won", null, { timeout: 5000 }).catch(() => {});
      ok = check((await page.evaluate(() => window.__GA__.status())) === "won", `${game.book}: actual click-through did not reach won`);
      ok = ok && check(await page.locator("#reflection").isVisible(), `${game.book}: reflection is not visible at the ending`);
      ok = ok && check((await page.evaluate(() => window.__GA__.state().found.length)) === stages.length, `${game.book}: not every line was recorded as found`);
      await page.reload({ waitUntil: "networkidle" });
      await waitReady(page);
      await page.waitForTimeout(200);
      check((await page.evaluate(() => window.__GA__.status())) === "won", `${game.book}: reload after winning restarted the game`);
    }
    check(errors.length === 0, `${game.book}: page error ${errors[0] || ""}`);
    results.push({ game: game.id, book: game.book, stages: stages.length, ok, milliseconds: Date.now() - started });
    await context.close();
  }

  // Phone layout: collapsing the prompt to its bookmark and finding a line must bring the card and Next back.
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const { page: phone } = await loadGame(mobile, "midsummer");
  const firstStage = await phone.evaluate(() => window.POEM_LAB_CONTENT.scenes.flatMap((scene) => scene.stages)[0]);
  await phone.locator("[data-rbp-minimize]").click();
  await phone.waitForTimeout(100);
  check(await phone.locator("#reader-boost-panel").isHidden(), "phone: minimising the card did not hide it");
  check(await phone.locator(".rbp-pill").isVisible(), "phone: the reading bookmark is not visible");
  await phone.locator(`[data-ga-action="mark-${firstStage.targetLineIds[0]}"]`).click({ timeout: 10000 });
  await phone.waitForTimeout(450);
  check(await phone.locator("#reader-boost-panel").isVisible(), "phone: the prompt card did not reopen after a correct line");
  check(await phone.locator("#next-button").isVisible(), "phone: Next button is not visible after a correct line");
  check((await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, "phone: horizontal overflow");
  await mobile.close();

  // Reduced motion must remove animation and sparkle rather than merely speed it up.
  const reduced = await browser.newContext({ viewport: { width: 1360, height: 950 }, reducedMotion: "reduce" });
  const { page: calm } = await loadGame(reduced, "midsummer");
  const calmStage = await calm.evaluate(() => window.POEM_LAB_CONTENT.scenes.flatMap((scene) => scene.stages)[0]);
  await calm.locator(`[data-ga-action="mark-${calmStage.targetLineIds[0]}"]`).click();
  await calm.waitForTimeout(120);
  check((await calm.locator(".rbp-spark").count()) === 0, "reduced motion: sparkles still spawn");
  check((await calm.evaluate(() => getComputedStyle(document.querySelector(".rbp-sentence.just-found")).animationName)) === "none", "reduced motion: found-line flash still animates");
  check((await calm.evaluate(() => getComputedStyle(document.getElementById("next-button")).animationName)) === "none", "reduced motion: Next reveal still animates");
  await reduced.close();

  // The site-wide glow layer must load and reveal without page errors.
  const glow = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const glowPage = await glow.newPage();
  const glowErrors = [];
  glowPage.on("pageerror", (error) => glowErrors.push(error.message));
  await glowPage.goto(`${base}/shelf`, { waitUntil: "networkidle", timeout: 60000 });
  await glowPage.waitForTimeout(700);
  check((await glowPage.locator(".glow-scroll-progress").count()) === 1, "glow: scroll progress layer missing on shelf");
  check((await glowPage.locator(".book-card.glow-in").count()) > 0, "glow: no shelf cards revealed");
  check(glowErrors.length === 0, `glow: page error ${glowErrors[0] || ""}`);
  await glowPage.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await glowPage.waitForTimeout(1400);
  check((await glowPage.locator(".glow-reveal:not(.glow-in)").count()) === 0, "glow: some shelf cards never revealed after scrolling");
  await glow.close();
} finally {
  await browser.close();
}

const report = { base, at: new Date().toISOString(), passed: failures.length === 0, results, failures };
const destination = process.env.JOLLIMO_QA_OUT || resolve(ROOT, "docs/reading-boost/qa-report.json");
fs.writeFileSync(destination, JSON.stringify(report, null, 2) + "\n");
for (const row of results) console.log(`${row.ok ? "PASS" : "FAIL"} ${row.book} — ${row.stages} stages — ${row.milliseconds}ms`);
for (const failure of failures) console.error(`FAIL ${failure}`);
console.log(failures.length ? `Reading Boost QA failed (${failures.length})` : `Reading Boost QA passed (${registry.length} games + phone + reduced motion + site glow)`);
process.exit(failures.length ? 1 : 0);
