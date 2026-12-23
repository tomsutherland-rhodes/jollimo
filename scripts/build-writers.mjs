import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { AUTHOR_META } from "../lib/catalogue-meta.mjs";

const ROOT = "C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/coming-soon";
const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const slugify = (value) => String(value || "").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase();
const BOX_NAMES = {
  england: "England", ireland: "Ireland", scotland: "Scotland", wales: "Wales",
  "north-america": "North America", africana: "Africana", oceana: "Oceana",
  "near-east": "Near East", "far-east": "Far East", world: "World",
};

const groups = new Map();
for (const book of CATALOGUE) {
  if (String(book.genre || "").toLowerCase() === "poetry") continue;
  const author = book.author || "Anonymous";
  if (!groups.has(author)) groups.set(author, []);
  groups.get(author).push(book);
}

let written = 0;
for (const [author, books] of groups) {
  const slug = slugify(author);
  const dir = join(ROOT, "writers", slug);
  if (existsSync(join(dir, "index.html"))) continue;
  const box = BOX_NAMES[AUTHOR_META[author]?.box] || "";
  const units = books.reduce((sum, book) => sum + (book.units?.length || 0), 0);
  const works = books
    .slice()
    .sort((a, b) => String(a.title).localeCompare(String(b.title)))
    .map((book) => `<li><a href="/book/${esc(book.slug)}/"><span>${esc(book.title)}</span><small>${book.units?.length || 0} units${book.year ? ` · ${esc(book.year)}` : ""}</small></a></li>`)
    .join("\n");
  const html = `<!doctype html>
<html lang="en" data-theme="paper">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(author)} — Jollimo</title>
<meta name="description" content="Works by ${esc(author)} in the Jollimo reading room.">
<link rel="icon" href="/icon.svg">
<link rel="stylesheet" href="/theme.css">
<style>
:root{--paper:#f3ede1;--ink:#232019;--muted:#6b6256;--faint:#8f8373;--rule:rgba(35,32,25,.16);--brass:#82541f;--plum:#5b3a6e;--serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;--sans:"Space Grotesk","Segoe UI",system-ui,sans-serif}
*{box-sizing:border-box}html{background:var(--paper)}body{margin:0;background:var(--paper);color:var(--ink);font-family:var(--sans)}a{color:inherit;text-decoration:none}
.writer-bar{width:min(1120px,calc(100%-56px));margin:0 auto;min-height:62px;display:flex;align-items:center;gap:24px;border-bottom:1px solid var(--rule)}
.brand{display:inline-flex;align-items:center;gap:9px;font:600 17px/1 var(--sans);letter-spacing:-.02em}.mark{width:24px;height:24px;border-radius:7px;display:grid;place-items:center;background:linear-gradient(145deg,#7b5591,#4d2d61);color:#f8f1e6;font:italic 14px/1 var(--serif)}
.writer-bar nav{margin-left:auto;display:flex;gap:22px;color:var(--muted);font:650 11px/1.3 var(--sans);letter-spacing:.13em;text-transform:uppercase}
.writer-bar nav a:hover{color:var(--ink)}
.writer-main{width:min(840px,calc(100%-56px));margin:0 auto;padding:clamp(44px,8vh,84px) 0 72px}
.kicker{margin:0 0 12px;color:var(--brass);font:650 11px/1.4 var(--sans);letter-spacing:.18em;text-transform:uppercase}
h1{margin:0 0 14px;font:400 clamp(48px,7vw,80px)/.93 var(--serif);letter-spacing:-.05em}
.lede{max-width:540px;margin:0 0 34px;color:var(--muted);font:17px/1.55 var(--serif)}
.works{list-style:none;margin:0;padding:0;border-top:1px solid var(--rule)}
.works li{border-bottom:1px solid var(--rule)}
.works a{display:flex;align-items:baseline;justify-content:space-between;gap:20px;padding:17px 0}
.works a:hover span{color:var(--plum)}
.works span{font:400 clamp(21px,3vw,30px)/1.15 var(--serif);letter-spacing:-.03em}
.works small{color:var(--faint);font:11px/1.4 var(--sans);white-space:nowrap}
.writer-foot{margin-top:34px;color:var(--faint);font:11px/1.5 var(--sans)}
.writer-foot a{color:var(--plum);text-decoration:none}
@media(max-width:600px){.writer-bar,.writer-main{width:calc(100% - 36px)}.writer-bar nav{gap:12px;font-size:11px}.writer-main{padding-top:42px}.works a{flex-direction:column;gap:4px}}
</style>
</head>
<body>
<header class="writer-bar"><a class="brand" href="/"><span class="mark">J</span><span>jollimo.</span></a><nav><a href="/shelf">Shelf</a><a href="/atlas">Atlas</a>${box ? `<a href="/atlas-system?box=${esc(AUTHOR_META[author]?.box)}">${esc(box)}</a>` : ""}</nav></header>
<main class="writer-main">
<p class="kicker">${box ? `${esc(box)} · ` : ""}writer</p>
<h1>${esc(author)}</h1>
<p class="lede">${books.length} work${books.length === 1 ? "" : "s"} · ${units} reading unit${units === 1 ? "" : "s"}.</p>
<ol class="works">${works}</ol>
<p class="writer-foot"><a href="/shelf">← the whole shelf</a></p>
</main>
</body>
</html>`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html, "utf8");
  written += 1;
}
console.log(`wrote ${written} writer pages (${groups.size} prose/play authors)`);
