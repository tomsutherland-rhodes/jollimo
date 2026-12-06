// Package the rebuild as a read-only preview under /new/ on the live site.
// The production root is not touched.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const DIST = "dist";
const TARGET = process.env.JOLLIMO_PREVIEW || resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "coming-soon", "new");
if (existsSync(TARGET)) rmSync(TARGET, { recursive: true, force: true });
cpSync(DIST, TARGET, { recursive: true });

for (const path of [join(TARGET, "login"), join(TARGET, "search")]) {
  if (existsSync(path)) rmSync(path, { recursive: true, force: true });
}

const rewrite = (html) => html
  .replace(/href="\/(?!\/|new\/)/g, 'href="/new/')
  .replace(/src="\/(?!\/|new\/)/g, 'src="/new/')
  .replace(/action="\/(?!\/|new\/)/g, 'action="/new/');

const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(html|css|js|json)$/.test(path)) {
      const text = readFileSync(path, "utf8");
      const next = path.endsWith(".css") ? text.replace(/url\("\/(?!\/|new\/)/g, 'url("/new/') : rewrite(text);
      if (next !== text) writeFileSync(path, next, "utf8");
    }
  }
};
walk(TARGET);
console.log(JSON.stringify({ target: TARGET, files: readdirSync(TARGET).length }));
