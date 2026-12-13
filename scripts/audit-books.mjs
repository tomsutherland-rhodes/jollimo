// Audit every public book and unit page for missing assets and broken targets.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { CATALOGUE } from "../lib/catalogue.mjs";

const ROOT = process.cwd();
const BOOK = join(ROOT, "book");
const ASTRO = join(ROOT, "_astro");
const failures = [];
const warnings = [];
const assetRefs = new Map();
const missingAssets = new Map();
const styleHashes = new Map();

function checkFile(path, label) {
  if (!existsSync(join(ROOT, path))) failures.push(`missing ${label}: ${path}`);
}

function checkAssets(html, page) {
  for (const match of html.matchAll(/_astro\/([A-Za-z0-9._-]+)/g)) {
    const name = match[1];
    assetRefs.set(name, (assetRefs.get(name) || 0) + 1);
    if (!existsSync(join(ASTRO, name))) {
      missingAssets.set(name, (missingAssets.get(name) || 0) + 1);
      failures.push(`missing /_astro/${name} referenced by ${page}`);
    }
  }
  const links = [...html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["']/gi)];
  if (!links.length) failures.push(`no stylesheet on ${page}`);
  for (const link of links) {
    const href = link[1];
    if (!href.startsWith("/_astro/")) continue;
    const name = href.slice("/_astro/".length);
    styleHashes.set(name, (styleHashes.get(name) || 0) + 1);
  }
}

let books = 0;
let units = 0;
let tocLinks = 0;
for (const work of CATALOGUE) {
  const index = join(BOOK, work.slug, "index.html");
  books += 1;
  if (!existsSync(index)) {
    failures.push(`missing book index: ${work.slug}`);
    continue;
  }
  const html = readFileSync(index, "utf8");
  checkAssets(html, `${work.slug}/index.html`);
  for (const match of html.matchAll(new RegExp(`href=["']/book/${work.slug}/(\\d+)/?["']`, "g"))) {
    tocLinks += 1;
    const ordinal = Number(match[1]);
    checkFile(`book/${work.slug}/${ordinal}/index.html`, `TOC target ${work.slug}/${ordinal}`);
  }
  for (let ordinal = 1; ordinal <= work.units.length; ordinal += 1) {
    const page = join(BOOK, work.slug, String(ordinal), "index.html");
    units += 1;
    if (!existsSync(page)) {
      failures.push(`missing unit page: ${work.slug}/${ordinal}`);
      continue;
    }
    const unitHtml = readFileSync(page, "utf8");
    checkAssets(unitHtml, `${work.slug}/${ordinal}/index.html`);
    if (!unitHtml.includes(`data-book="${work.slug}"`)) warnings.push(`no data-book on ${work.slug}/${ordinal}`);
    if (!unitHtml.includes("reading-body")) warnings.push(`no reading body on ${work.slug}/${ordinal}`);
  }
}

const search = JSON.parse(readFileSync(join(ROOT, "search-index.json"), "utf8"));
for (const row of search) {
  const path = row.href.replace(/^\//, "").replace(/\/$/, "");
  if (!existsSync(join(ROOT, path, "index.html"))) failures.push(`search dead link: ${row.href}`);
}

// Every public shelf/book link on the hand-built static pages.
for (const [page, html] of [
  ["shelf/index.html", readFileSync(join(ROOT, "shelf/index.html"), "utf8")],
]) {
  for (const match of html.matchAll(/href=["']\/book\/([^"'#?]+)/g)) {
    const [slug, ordinal] = match[1].replace(/\/$/, "").split("/");
    if (!existsSync(join(BOOK, slug, ordinal ? `${ordinal}/index.html` : "index.html"))) {
      failures.push(`shelf dead link: ${match[0]} on ${page}`);
    }
  }
}

const report = {
  catalogue_works: CATALOGUE.length,
  book_indexes: books,
  unit_pages: units,
  toc_links: tocLinks,
  search_rows: search.length,
  distinct_asset_refs: assetRefs.size,
  distinct_stylesheets: Object.fromEntries([...styleHashes.entries()].sort()),
  missing_assets: Object.fromEntries(missingAssets),
  failures: failures.length,
  warnings: warnings.length,
  failure_sample: failures.slice(0, 20),
  warning_sample: warnings.slice(0, 10),
};
console.log(JSON.stringify(report, null, 2));
if (failures.length) process.exit(1);
