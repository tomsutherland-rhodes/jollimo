// Navigation logic test — audit every internal link emitted by the app against
// the route table (vercel.json redirects/rewrites) and the static page tree.
// Reports links whose target does not resolve. No browser needed.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const vercel = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));

function pattern(source) {
  let s = source.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  s = s.replace(/:([A-Za-z0-9_]+)\*/g, ".*");
  s = s.replace(/:([A-Za-z0-9_]+)/g, "[^/]+");
  s = s.replace(/\*/g, "[^/]*");
  s = s.replace(/\/$/, "/?");
  return new RegExp("^" + s + "$");
}
const redirects = (vercel.redirects || []).map((r) => ({ source: r.source, re: pattern(r.source), dest: r.destination }));
const rewrites = (vercel.rewrites || []).map((r) => ({ source: r.source, re: pattern(r.source), dest: r.destination }));

function resolve(path) {
  const p = path.split(/[?#]/)[0];
  if (!p.startsWith("/")) return null;
  for (const r of redirects) if (r.re.test(p)) return `redirect→${r.dest}`;
  for (const r of rewrites) if (r.re.test(p)) return `rewrite→${r.dest}`;
  if (p.startsWith("/api/")) return "api-catchall";
  if (p.startsWith("/_astro/")) return "asset";
  if (p.startsWith("/fonts/")) return "asset";
  const rel = p.replace(/^\/+/, "");
  for (const c of [rel, rel + "/index.html", rel.replace(/\/+$/, "") + "/index.html"]) {
    if (c && existsSync(join(root, c))) return `static:${c}`;
  }
  return null;
}

function collect(dir, exts) {
  const out = [];
  for (const f of readdirSync(dir)) {
    const full = join(dir, f);
    if (statSync(full).isDirectory()) continue;
    if (!exts.some((e) => f.endsWith(e))) continue;
    out.push(full);
  }
  return out;
}

const files = [
  ...collect(join(root, "lib"), [".mjs", ".js"]),
  ...["reader-live.js", "reader-app.js", "reader-support.js", "social.js", "search.js"].map((f) => join(root, f)).filter((f) => existsSync(f)),
  ...["shelf/index.html", "welcome/index.html"].map((f) => join(root, f)).filter((f) => existsSync(f)),
];

const hrefs = new Map(); // target -> [file]
const hrefRe = /href\s*=\s*["'](\/[^"'#?]*)/g;
for (const file of files) {
  const src = readFileSync(file, "utf8");
  let m;
  while ((m = hrefRe.exec(src))) {
    const target = m[1];
    if (target === "/") continue; // root handled by redirect
    if (target.includes("$") || target.includes("{")) continue; // template literal, resolved at runtime
    if (!hrefs.has(target)) hrefs.set(target, []);
    hrefs.get(target).push(file.replace(root, ""));
  }
}

const broken = [];
const resolved = [];
for (const [target, files] of hrefs) {
  const how = resolve(target);
  (how ? resolved : broken).push({ target, how, files });
}

console.log(`scanned ${files.length} files, ${hrefs.size} distinct internal links`);
console.log(`resolved: ${resolved.length}`);
console.log(`BROKEN: ${broken.length}`);
for (const b of broken) {
  console.log(`  ✗ ${b.target}\n      in: ${[...new Set(b.files)].join(", ")}`);
}
