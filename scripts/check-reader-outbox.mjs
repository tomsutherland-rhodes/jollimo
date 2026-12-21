#!/usr/bin/env node
// Local-first outbox browser check. Runs against the built files on a localhost server.
// The mocked /note route fails first (like a dropped school Wi-Fi request), then succeeds.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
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
  console.error("Reader outbox QA needs Playwright. Set PLAYWRIGHT_PATH to an installed playwright module.");
  process.exit(1);
}

const types = { ".html": "text/html;charset=utf-8", ".js": "text/javascript;charset=utf-8", ".css": "text/css;charset=utf-8", ".json": "application/json", ".woff2": "font/woff2" };
const server = http.createServer((request, response) => {
  let pathname = decodeURIComponent((request.url || "/").split("?")[0]);
  if (pathname === "/field" || pathname === "/me") { response.writeHead(404); response.end(); return; }
  if (pathname.endsWith("/")) pathname += "index.html";
  const file = path.join(ROOT, pathname);
  if (!fs.existsSync(file)) { response.writeHead(404); response.end(); return; }
  response.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(response);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await playwright.chromium.launch();
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); return ok; };

async function makeContext(viewport) {
  const context = await browser.newContext({ viewport });
  let online = false;
  let notes = 0;
  let reviews = 0;
  let liveBeats = 0;
  const offlineBatches = [];
  await context.route("**/me", (route) => route.fulfill({ json: { ok: true, role: "pupil", code: "123456", penName: "Test Reader" } }));
  await context.route("**/note", (route) => {
    if (!online) return route.abort("failed");
    notes += 1;
    return route.fulfill({ status: 200, json: { ok: true, id: "11111111-1111-4111-8111-111111111111", pending: true, created: true } });
  });
  await context.route("**/note-review", (route) => {
    reviews += 1;
    return route.fulfill({ status: 200, json: { ok: true, published: true } });
  });
  await context.route("**/beat", (route) => {
    if (!online) return route.abort("failed");
    liveBeats += 1;
    return route.fulfill({ status: 200, json: { ok: true, credited: 5 } });
  });
  await context.route("**/beat-offline", (route) => {
    if (!online) return route.abort("failed");
    const batch = JSON.parse(new URLSearchParams(route.request().postData() || "").get("batch") || "[]");
    offlineBatches.push(batch);
    return route.fulfill({ status: 200, json: { ok: true, results: batch.map((entry) => ({ id: entry.id, credited: Math.min(8, Number(entry.elapsed) || 0) })) } });
  });
  await context.route("**/game-session", (route) => route.fulfill({ status: 200, json: { ok: true, recorded: true } }));
  return {
    context, get notes() { return notes; }, get reviews() { return reviews; }, get liveBeats() { return liveBeats; }, get offlineBatches() { return offlineBatches; },
    goOnline() { online = true; },
  };
}

const noteCount = (page) => page.evaluate(async () => (await window.__JollimoOutbox.records()).filter((record) => record.kind === "note").length);

try {
  // A normal annotation: local first, survives reload, syncs only when online.
  const normal = await makeContext({ width: 1360, height: 950 });
  const page = await normal.context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}/book/susan-b-anthony-womens-right-to-vote/1/`, { waitUntil: "networkidle", timeout: 120000 });
  await page.waitForFunction(() => Boolean(window.__JollimoOutbox));
  await page.waitForFunction(() => localStorage.getItem("jollimo.outbox.owner") === "123456");
  await page.fill("#local-note-form textarea", "A thought saved on the bus without signal.");
  await page.locator("#local-note-form button[type=submit]").click();
  await page.waitForSelector(".note-pending");
  await page.locator(".note-outbox-state", { hasText: "Saved on this device" }).waitFor({ timeout: 4000 });
  check((await page.locator(".note-outbox-state").textContent()).includes("Saved on this device"), "outbox: pending state is not shown");
  check((await noteCount(page)) === 1, "outbox: failed /note was not written locally");
  check(normal.notes === 0, "outbox: the failed request was unexpectedly counted");

  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".note-pending");
  check((await noteCount(page)) === 1, "outbox: local note was lost on reload");
  await page.evaluate(async () => {
    window.__JollimoOutbox.setOwner("999999", "pupil");
    await window.__JollimoOutbox.flush();
  });
  await page.locator(".note-outbox-state", { hasText: "Sign in as the reader" }).waitFor({ timeout: 4000 });
  check(normal.notes === 0, "outbox: a different signed-in reader was allowed to upload it");
  check((await page.locator(".note-outbox-state").textContent()).includes("Sign in as the reader"), "outbox: account boundary is not explained");
  normal.goOnline();
  await page.evaluate(async () => {
    window.__JollimoOutbox.setOwner("123456", "pupil");
    await window.__JollimoOutbox.flush();
  });
  await page.waitForTimeout(900);
  check(normal.notes === 1, "outbox: reconnect did not send the note once");
  check(normal.reviews === 1, "outbox: synced annotation did not enter model review");
  check((await noteCount(page)) === 0, "outbox: synced note stayed queued");
  check(errors.length === 0, `outbox: page error ${errors[0] || ""}`);
  await normal.context.close();

  // Reading Boost's auto-kept lines use the same outbox but do not enter sharing review or reload the play surface.
  const boost = await makeContext({ width: 1360, height: 950 });
  const boostPage = await boost.context.newPage();
  await boostPage.goto(`${base}/book/susan-b-anthony-womens-right-to-vote/1/?boost=1`, { waitUntil: "networkidle", timeout: 120000 });
  await boostPage.waitForFunction(() => window.__GA_READY__ === true && Boolean(window.__JollimoOutbox));
  await boostPage.waitForTimeout(500);
  const target = await boostPage.evaluate(() => window.POEM_LAB_CONTENT.scenes[0].stages[0].targetLineIds[0]);
  await boostPage.locator(`[data-ga-action="mark-${target}"]`).click();
  await boostPage.waitForTimeout(500);
  check((await noteCount(boostPage)) === 1, "outbox: auto-kept Boost line was not stored offline");
  boost.goOnline();
  await boostPage.evaluate(() => window.dispatchEvent(new Event("online")));
  await boostPage.waitForTimeout(700);
  check(boost.notes === 1, "outbox: auto-kept line did not sync");
  check(boost.reviews === 0, "outbox: auto-kept line wrongly entered sharing review");
  check((await boostPage.evaluate(() => window.__GA__.status())) === "playing", "outbox: auto-keep sync interrupted Boost");
  await boost.context.close();

  // Offline reading: the regular heartbeat fails, a timestamped beat is kept locally,
  // and it syncs as one batch only after reconnect — never as a note.
  const reading = await makeContext({ width: 1360, height: 950 });
  const readerPage = await reading.context.newPage();
  await readerPage.goto(`${base}/book/susan-b-anthony-womens-right-to-vote/1/`, { waitUntil: "networkidle", timeout: 120000 });
  await readerPage.waitForFunction(() => Boolean(window.__JollimoOutbox) && localStorage.getItem("jollimo.outbox.ownerRole") === "pupil");
  let beats = [];
  for (let attempt = 0; attempt < 50 && !beats.length; attempt += 1) {
    await readerPage.waitForTimeout(200);
    beats = await readerPage.evaluate(async () => (await window.__JollimoOutbox.records()).filter((record) => record.kind === "beat"));
  }
  const beat = JSON.parse(beats[0].body);
  check(beats.length >= 1, "offline reading: failed heartbeat was not queued");
  check(Number.isFinite(Date.parse(beat.at)) && beat.elapsed >= 1, "offline reading: beat has no original time or readable duration");
  check(Boolean(beat.book && beat.chapter && beat.unit), "offline reading: beat lost its book location");
  check((await readerPage.locator(".note-pending").count()) === 0, "offline reading: a beat was rendered as an annotation");
  reading.goOnline();
  await readerPage.evaluate(() => window.dispatchEvent(new Event("online")));
  await readerPage.waitForTimeout(700);
  check(reading.offlineBatches.length === 1, "offline reading: reconnect did not send one batch");
  check(reading.offlineBatches[0]?.some((entry) => entry.id === beats[0].id), "offline reading: batch lost the local beat id");
  check((await readerPage.evaluate(async () => (await window.__JollimoOutbox.records()).filter((record) => record.kind === "beat").length)) === 0, "offline reading: sent beat stayed queued");
  check(reading.reviews === 0 && reading.notes === 0, "offline reading: heartbeat entered the annotation path");
  await reading.context.close();
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  for (const failure of failures) console.error(`FAIL ${failure}`);
  console.error(`Reader outbox QA failed (${failures.length})`);
  process.exit(1);
}
console.log("Reader outbox QA passed (local save, reload, account boundary, sync, review, Boost auto-keep, offline reading batch)");
