// Install the root-mode new app over the live static shell, keeping the old
// index at /classic/index.html for rollback. Old console/login/API and old
// chapter pages remain in place.
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const dist = process.env.JOLLIMO_DIST || resolve(here, "..", "dist");
const site = process.env.JOLLIMO_SITE || resolve(here, "..", "..", "coming-soon");
if (!existsSync(join(dist, "index.html"))) throw new Error("no root build in rebuild/dist");

const classic = join(site, "classic");
mkdirSync(classic, { recursive: true });
if (!existsSync(join(classic, "index.html"))) copyFileSync(join(site, "index.html"), join(classic, "index.html"));
const builtBook = join(dist, "book");
const installedBook = join(site, "book");
for (const entry of readdirSync(dist)) {
  if (entry.endsWith(".js") || entry.endsWith(".css")) {
    copyFileSync(join(dist, entry), join(site, entry));
  }
}
if (existsSync(builtBook) && existsSync(installedBook)) {
  const wanted = new Set(readdirSync(builtBook, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name));
  for (const entry of readdirSync(installedBook, { withFileTypes: true })) {
    if (entry.isDirectory() && !wanted.has(entry.name)) rmSync(join(installedBook, entry.name), { recursive: true, force: true });
  }
}
for (const dir of ["book", "poets", "writers", "search", "_astro"]) {
  const from = join(dist, dir);
  if (!existsSync(from)) continue;
  cpSync(from, join(site, dir), { recursive: true, force: true });
}
copyFileSync(join(dist, "index.html"), join(site, "index.html"));
console.log("root app installed; old index saved at classic/index.html");

