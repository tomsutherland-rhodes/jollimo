import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { READER_CLIENT_ASSETS } from "./reader-client-assets.mjs";
import { CATALOGUE } from "../lib/catalogue.mjs";

const root = process.cwd();
const rebuild = join(root, "rebuild-src");
const dist = join(rebuild, "dist");
const stage = process.argv.includes("--stage");
const check = process.argv.includes("--check");

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", shell: true, env: { ...process.env, PUBLIC_APP_ROOT: "true", PUBLIC_PREVIEW: "false" } });
  if (result.status !== 0) process.exit(result.status || 1);
}

// Windows indexing and antivirus can briefly hold a just-replaced file. Retrying
// a replace is safer than aborting a 6,000-page stage halfway through.
const STAGE_RETRY_CODES = new Set(["EPIPE", "EBUSY", "EPERM", "EACCES"]);
function stageWithRetry(work) {
  let lastError = null;
  for (let attempt = 0; attempt < 7; attempt += 1) {
    try {
      return work();
    } catch (error) {
      lastError = error;
      if (!STAGE_RETRY_CODES.has(error?.code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40 * (attempt + 1));
    }
  }
  throw lastError;
}
function stageCopyFile(source, destination) {
  stageWithRetry(() => copyFileSync(source, destination));
}

function htmlFiles(directory) {
  const out = [];
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    const info = statSync(path);
    if (info.isDirectory()) out.push(...htmlFiles(path));
    else if (name.endsWith(".html")) out.push(path);
  }
  return out;
}

function localTarget(ref, page) {
  const clean = ref.split("?")[0].split("#")[0];
  if (!clean || /^(?:https?:)?\/\//i.test(clean) || clean.startsWith("data:") || clean.startsWith("#")) return null;
  return clean.startsWith("/") ? join(dist, clean.slice(1)) : resolve(page, "..", clean);
}

function checkAssets() {
  const pages = htmlFiles(dist);
  const missing = [];
  let refs = 0;
  for (const page of pages) {
    const html = readFileSync(page, "utf8");
    for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
      if (!/rel\s*=\s*["']?[^"'>]*stylesheet/i.test(tag)) continue;
      const href = /href\s*=\s*["']([^"']+)/i.exec(tag)?.[1];
      if (!href) continue;
      refs += 1;
      const target = localTarget(href, page);
      const rootTarget = href.startsWith("/") ? join(root, href.split("?")[0].split("#")[0].slice(1)) : null;
      if (target && !existsSync(target) && !(rootTarget && existsSync(rootTarget))) missing.push(`${page.slice(dist.length + 1)} -> ${href}`);
    }
    for (const tag of html.match(/<script\b[^>]*>/gi) || []) {
      const src = /src\s*=\s*["']([^"']+)/i.exec(tag)?.[1];
      if (!src) continue;
      refs += 1;
      const target = localTarget(src, page);
      const rootTarget = src.startsWith("/") ? join(root, src.split("?")[0].split("#")[0].slice(1)) : null;
      if (target && !existsSync(target) && !(rootTarget && existsSync(rootTarget))) missing.push(`${page.slice(dist.length + 1)} -> ${src}`);
    }
  }
  if (missing.length) {
    console.error(`asset check failed: ${missing.length} missing reference(s)`);
    for (const line of missing.slice(0, 30)) console.error(`  ${line}`);
    process.exit(1);
  }
  console.log(`asset check: ${refs} references across ${pages.length} pages, all present`);
}

function eachCataloguePage(visit) {
  let pages = 0;
  for (const book of CATALOGUE) {
    const bookPage = join("book", book.slug, "index.html");
    visit(bookPage);
    pages += 1;
    for (const unit of book.units || []) {
      visit(join("book", book.slug, String(unit.index), "index.html"));
      pages += 1;
    }
  }
  return pages;
}

function rootBookIndexes() {
  const base = join(root, "book");
  const out = [];
  if (!existsSync(base)) return out;
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name === "index.html") out.push(relative(root, path));
    }
  };
  walk(base);
  return out;
}

function stageBookPages() {
  const bookDir = join(dist, "book");
  if (!existsSync(bookDir)) throw new Error("no dist/book output");
  const relativePages = [];
  eachCataloguePage((relativePage) => relativePages.push(relativePage));
  const missing = relativePages.filter((relativePage) => !existsSync(join(dist, relativePage)));
  if (missing.length) throw new Error(`missing built book page(s): ${missing.slice(0, 10).join(", ")}`);
  const expected = new Set(relativePages);
  let copied = 0;
  for (const relativePage of relativePages) {
    const source = join(dist, relativePage);
    const destination = join(root, relativePage);
    mkdirSync(dirname(destination), { recursive: true });
    stageCopyFile(source, destination);
    copied += 1;
  }
  const removed = rootBookIndexes().filter((relativePage) => !expected.has(relativePage));
  for (const relativePage of removed) rmSync(join(root, relativePage), { force: true });
  for (const name of READER_CLIENT_ASSETS) {
    const source = join(dist, name);
    if (!existsSync(source)) throw new Error(`missing built script ${name}`);
    stageCopyFile(source, join(root, name));
  }
  const astroSource = join(dist, "_astro");
  if (existsSync(astroSource)) {
    mkdirSync(join(root, "_astro"), { recursive: true });
    stageWithRetry(() => cpSync(astroSource, join(root, "_astro"), { recursive: true, force: true }));
  }
  console.log(`staged ${copied} catalogue book pages and reader scripts${removed.length ? `; removed ${removed.length} out-of-catalogue page(s)` : ""}`);
}

function stageShelfPages() {
  const shelfPage = join(dist, "index.html");
  if (!existsSync(shelfPage)) throw new Error("no dist/index.html output");
  mkdirSync(join(root, "shelf"), { recursive: true });
  stageCopyFile(shelfPage, join(root, "shelf", "index.html"));
  const searchPage = join(dist, "search", "index.html");
  if (!existsSync(searchPage)) throw new Error("no dist/search/index.html output");
  mkdirSync(join(root, "search"), { recursive: true });
  stageCopyFile(searchPage, join(root, "search", "index.html"));
  for (const name of ["poets", "writers"]) {
    const source = join(dist, name);
    if (!existsSync(source)) throw new Error(`no dist/${name} output`);
    rmSync(join(root, name), { recursive: true, force: true });
    stageWithRetry(() => cpSync(source, join(root, name), { recursive: true, force: true }));
  }
  console.log("staged shelf/index.html, search/index.html, poets/ and writers/");
}

function checkBookPages() {
  const bookDir = join(dist, "book");
  if (!existsSync(bookDir)) throw new Error("no dist/book output");
  const missing = [];
  const different = [];
  const expected = new Set();
  const pages = eachCataloguePage((relativePage) => {
    expected.add(relativePage);
    const source = join(dist, relativePage);
    const destination = join(root, relativePage);
    if (!existsSync(source) || !existsSync(destination)) {
      missing.push(relativePage);
      return;
    }
    if (readFileSync(source, "utf8") !== readFileSync(destination, "utf8")) different.push(relativePage);
  });
  const extra = rootBookIndexes().filter((relativePage) => !expected.has(relativePage));
  if (missing.length || different.length || extra.length) {
    console.error(`generated page check failed: ${missing.length} missing, ${different.length} different, ${extra.length} out-of-catalogue across ${pages} catalogue pages`);
    for (const item of [...missing, ...different, ...extra].slice(0, 30)) console.error(`  ${item}`);
    process.exit(1);
  }
  console.log(`generated page check: ${pages} catalogue pages match the fresh build`);
}

function filesUnder(directory, base = directory, out = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) filesUnder(path, base, out);
    else out.push(relative(base, path).replaceAll("\\", "/"));
  }
  return out.sort();
}

function checkShelfPages() {
  const failures = [];
  const shelfBuild = join(dist, "index.html");
  const shelfRoot = join(root, "shelf", "index.html");
  if (!existsSync(shelfRoot)) failures.push("shelf/index.html is missing");
  else if (!existsSync(shelfBuild) || readFileSync(shelfBuild, "utf8") !== readFileSync(shelfRoot, "utf8")) {
    failures.push("shelf/index.html differs from the fresh build");
  }
  const searchBuild = join(dist, "search", "index.html");
  const searchRoot = join(root, "search", "index.html");
  if (!existsSync(searchRoot)) failures.push("search/index.html is missing");
  else if (!existsSync(searchBuild) || readFileSync(searchBuild, "utf8") !== readFileSync(searchRoot, "utf8")) {
    failures.push("search/index.html differs from the fresh build");
  }
  for (const name of ["poets", "writers"]) {
    const built = join(dist, name);
    const staged = join(root, name);
    if (!existsSync(staged)) {
      failures.push(`${name}/ is missing`);
      continue;
    }
    if (!existsSync(built)) {
      failures.push(`dist/${name}/ is missing from the fresh build`);
      continue;
    }
    const builtFiles = filesUnder(built);
    const stagedFiles = filesUnder(staged);
    const missing = builtFiles.filter((file) => !stagedFiles.includes(file));
    const extra = stagedFiles.filter((file) => !builtFiles.includes(file));
    const different = builtFiles.filter((file) => stagedFiles.includes(file)
      && readFileSync(join(built, file), "utf8") !== readFileSync(join(staged, file), "utf8"));
    if (missing.length || extra.length || different.length) {
      failures.push(`${name}/ differs: ${missing.length} missing, ${different.length} different, ${extra.length} extra`);
    }
  }
  if (failures.length) {
    console.error("shelf page check failed:");
    for (const failure of failures) console.error(`  ${failure}`);
    process.exit(1);
  }
  console.log("shelf page check: shelf/index.html, search/index.html, poets/ and writers/ match the fresh build");
}

if (!existsSync(rebuild)) throw new Error("rebuild-src is missing");
run("corepack", ["pnpm", "build"], rebuild);
checkAssets();
if (stage) {
  stageBookPages();
  stageShelfPages();
}
if (check) {
  checkBookPages();
  checkShelfPages();
}
