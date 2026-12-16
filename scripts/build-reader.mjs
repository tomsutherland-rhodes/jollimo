import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { READER_CLIENT_ASSETS } from "./reader-client-assets.mjs";

const root = process.cwd();
const rebuild = join(root, "rebuild-src");
const dist = join(rebuild, "dist");
const stage = process.argv.includes("--stage");

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", shell: true, env: { ...process.env, PUBLIC_APP_ROOT: "true", PUBLIC_PREVIEW: "false" } });
  if (result.status !== 0) process.exit(result.status || 1);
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

function stageWindowedReader() {
  const bookDir = join(dist, "book");
  if (!existsSync(bookDir)) throw new Error("no dist/book output");
  let copied = 0;
  for (const book of readdirSync(bookDir)) {
    const bookPath = join(bookDir, book);
    if (!statSync(bookPath).isDirectory()) continue;
    for (const unit of readdirSync(bookPath)) {
      const source = join(bookPath, unit, "index.html");
      if (!existsSync(source)) continue;
      if (!readFileSync(source, "utf8").includes('data-word-mode="window"')) continue;
      const destination = join(root, "book", book, unit);
      mkdirSync(destination, { recursive: true });
      cpSync(source, join(destination, "index.html"));
      copied += 1;
    }
  }
  for (const name of READER_CLIENT_ASSETS) {
    const source = join(dist, name);
    if (!existsSync(source)) throw new Error(`missing built script ${name}`);
    cpSync(source, join(root, name));
  }
  const astroSource = join(dist, "_astro");
  if (existsSync(astroSource)) {
    mkdirSync(join(root, "_astro"), { recursive: true });
    cpSync(astroSource, join(root, "_astro"), { recursive: true, force: true });
  }
  console.log(`staged ${copied} windowed pages and reader scripts`);
}

if (!existsSync(rebuild)) throw new Error("rebuild-src is missing");
run("corepack", ["pnpm", "build"], rebuild);
checkAssets();
if (stage) stageWindowedReader();
