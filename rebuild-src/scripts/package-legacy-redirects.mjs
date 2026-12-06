// Generate /new/<old book path>.html redirects to the new reader routes.
// These live only under /new and do not change the live root paths.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const site = "C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/coming-soon";
const targetRoot = join(site, "new");
const skip = new Set(["new", "api", "lib", "node_modules"]);
let generated = 0;

const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const rel = relative(site, path);
    if (skip.has(rel.split("\\")[0])) continue;
    if (statSync(path).isDirectory()) { walk(path); continue; }
    if (!path.endsWith(".html")) continue;
    const html = readFileSync(path, "utf8");
    const book = html.match(/data-book="([^"]+)"/)?.[1];
    const chapter = html.match(/data-chapter="([^"]+)"/)?.[1];
    if (!book || !chapter) continue;
    const target = `/new/book/${encodeURIComponent(book)}/${encodeURIComponent(chapter)}/`;
    const out = join(targetRoot, rel);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${target}"><link rel="canonical" href="${target}"><title>Opening the new reader…</title></head><body><p>This chapter has moved. <a href="${target}">Open the new reader</a>.</p></body></html>`, "utf8");
    generated += 1;
  }
};
walk(site);
console.log(JSON.stringify({ generated }));
