#!/usr/bin/env node
// Verify the hidden Second-reader notes in the raw HTML and the rendered DOM.
// Usage: JOLLIMO_BASE=https://jollimo.com node scripts/check-second-reader-notes.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SECOND_READER_PAGES, secondReaderComment } from "../lib/second-reader-notes.mjs";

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
  console.error("Second-reader QA needs Playwright. Set PLAYWRIGHT_PATH to an installed playwright module.");
  process.exit(1);
}
const base = (process.env.JOLLIMO_BASE || "https://jollimo.com").replace(/\/+$/, "");
const limit = Number(process.env.JOLLIMO_SECOND_READER_LIMIT || 0);
const pages = limit > 0 ? SECOND_READER_PAGES.slice(0, limit) : SECOND_READER_PAGES;
const failures = [];
const fail = (code, message) => { failures.push(`${code}: ${message}`); };
const marker = "SECOND-READER NOTE";

async function fetchAll() {
  const out = new Map();
  let next = 0;
  const worker = async () => {
    while (next < pages.length) {
      const page = pages[next++];
      try {
        const response = await fetch(`${base}${page.path}`, { headers: { "user-agent": "Jollimo Second-reader QA/1.0" } });
        if (!response.ok) { fail(page.code, `raw fetch ${response.status} for ${page.path}`); continue; }
        out.set(page.code, await response.text());
      } catch (error) {
        fail(page.code, `raw fetch failed: ${error.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
}

const raw = await fetchAll();
let exact = 0, placed = 0;
for (const page of pages) {
  const html = raw.get(page.code);
  if (!html) continue;
  const expected = secondReaderComment(page.code);
  const occurrences = [...html.matchAll(/<!-- SECOND-READER NOTE/g)].length;
  if (occurrences !== 1) fail(page.code, `expected 1 comment, found ${occurrences}`);
  if (!html.includes(expected)) fail(page.code, "comment text does not match the required copy/code");
  if (html.includes("&lt;!-- SECOND-READER NOTE")) fail(page.code, "comment is escaped instead of literal HTML");
  const at = html.indexOf(expected);
  if (at >= 0 && html.slice(0, at).endsWith("</p>") && html.slice(at + expected.length).startsWith("</div></article>")) placed += 1;
  else fail(page.code, "comment is not immediately after the last reading paragraph and before </article>");
  if (expected.slice(4, -3).includes("--")) fail(page.code, "comment body contains --");
  exact += html.includes(expected) ? 1 : 0;
}

const browser = await playwright.chromium.launch();
let textAbsent = 0, ariaAbsent = 0, commentNodes = 0;
try {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  for (const item of pages) {
    const html = raw.get(item.code);
    if (!html) continue;
    await page.setContent(html, { waitUntil: "domcontentloaded", timeout: 30000 });
    const result = await page.evaluate((needle) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
      let comments = 0, node;
      while ((node = walker.nextNode())) if (node.data.includes(needle)) comments += 1;
      const text = document.body.innerText || "";
      return { comments, inText: text.includes(needle) || text.includes("thomassutherland@rdfzxishan.cn") };
    }, marker);
    if (result.comments === 1) commentNodes += 1;
    else fail(item.code, `rendered DOM has ${result.comments} note comment nodes`);
    if (!result.inText) textAbsent += 1;
    else fail(item.code, "note text leaked into document.body.innerText");
    const aria = await page.locator("body").ariaSnapshot({ timeout: 20000 });
    if (!aria.includes(marker) && !aria.includes("thomassutherland@rdfzxishan.cn")) ariaAbsent += 1;
    else fail(item.code, "note text appeared in the accessibility tree snapshot");
  }
  await context.close();
} finally {
  await browser.close();
}

// No page outside the map should contain the marker on disk.
let nonTargetHits = 0, scanned = 0;
const targets = new Set(SECOND_READER_PAGES.map((page) => join(ROOT, page.path.slice(1), "index.html")));
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.name.endsWith(".html")) {
      scanned += 1;
      if (!targets.has(path) && fs.readFileSync(path, "utf8").includes(marker)) nonTargetHits += 1;
    }
  }
};
walk(join(ROOT, "book"));
if (nonTargetHits) failures.push(`non-target pages contain the marker: ${nonTargetHits}`);

const report = {
  base,
  at: new Date().toISOString(),
  passed: failures.length === 0,
  pages: pages.length,
  raw: { fetched: raw.size, exact, placed, uniqueCodes: new Set(pages.map((page) => page.code)).size },
  rendered: { textAbsent, ariaAbsent, commentNodes },
  nonTarget: { scanned, hits: nonTargetHits },
  failures,
};
fs.writeFileSync(resolve(ROOT, process.env.JOLLIMO_SECOND_READER_QA_OUT || "docs/second-reader-notes-qa.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
if (failures.length) process.exitCode = 1;
