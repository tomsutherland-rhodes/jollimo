import fs from "node:fs";

const repo = "C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/coming-soon";
const catalogPath = `${repo}/lib/catalogue.mjs`;
const { CATALOGUE } = await import(`file://${catalogPath}`);

const slugify = (value) => String(value || "").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase();
const missing = [];

for (const book of CATALOGUE) {
  if (!fs.existsSync(`${repo}/book/${book.slug}/index.html`)) missing.push(`/book/${book.slug}/`);
  for (const unit of book.units || []) {
    if (!fs.existsSync(`${repo}/book/${book.slug}/${unit.index}/index.html`)) missing.push(`/book/${book.slug}/${unit.index}/`);
  }
}

const authors = new Map();
for (const book of CATALOGUE) {
  const kind = String(book.genre || "").toLowerCase() === "poetry" ? "poets" : "writers";
  authors.set(`${kind}/${slugify(book.author)}`, true);
}
for (const key of authors.keys()) {
  if (!fs.existsSync(`${repo}/${key}/index.html`)) missing.push(`/${key}/`);
}

const rootReader = fs.readFileSync(`${repo}/reader-app.js`, "utf8");
const builtReader = fs.readFileSync(`${repo}/rebuild-src/public/reader-app.js`, "utf8");
if (rootReader !== builtReader) missing.push("reader-app.js differs from rebuild-src/public/reader-app.js");

if (missing.length) {
  console.error(`Release audit failed: ${missing.length} problem(s)`);
  for (const item of missing.slice(0, 80)) console.error(`  MISSING ${item}`);
  process.exit(1);
}

console.log(JSON.stringify({ ok: true, books: CATALOGUE.length, units: CATALOGUE.reduce((n, b) => n + (b.units?.length || 0), 0), authors: authors.size }));
