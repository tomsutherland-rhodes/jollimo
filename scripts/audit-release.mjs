import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { READER_CLIENT_ASSETS } from "./reader-client-assets.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = path.join(repo, "lib", "catalogue.mjs");
const { CATALOGUE } = await import(pathToFileURL(catalogPath).href);

const slugify = (value) => String(value || "").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase();
const missing = [];

for (const book of CATALOGUE) {
  if (!fs.existsSync(path.join(repo, "book", book.slug, "index.html"))) missing.push(`/book/${book.slug}/`);
  for (const unit of book.units || []) {
    if (!fs.existsSync(path.join(repo, "book", book.slug, String(unit.index), "index.html"))) missing.push(`/book/${book.slug}/${unit.index}/`);
  }
}

const authors = new Map();
for (const book of CATALOGUE) {
  const kind = String(book.genre || "").toLowerCase() === "poetry" ? "poets" : "writers";
  authors.set(`${kind}/${slugify(book.author)}`, true);
}
for (const key of authors.keys()) {
  if (!fs.existsSync(path.join(repo, key, "index.html"))) missing.push(`/${key}/`);
}

for (const name of READER_CLIENT_ASSETS) {
  const served = path.join(repo, name);
  const source = path.join(repo, "rebuild-src", "public", name);
  if (!fs.existsSync(source)) missing.push(`rebuild-src/public/${name} is missing`);
  else if (!fs.existsSync(served)) missing.push(`${name} is missing from the repository root`);
  else if (fs.readFileSync(served, "utf8") !== fs.readFileSync(source, "utf8")) {
    missing.push(`${name} differs from rebuild-src/public/${name}`);
  }
}

const notesSource = path.join(repo, "lib", "notes.js");
const notesCopies = [];
for (const entry of fs.readdirSync(repo, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const copy = path.join(repo, entry.name, "notes.js");
  if (fs.existsSync(copy)) notesCopies.push({ label: `${entry.name}/notes.js`, file: copy });
}
if (!fs.existsSync(notesSource)) missing.push("lib/notes.js is missing");
else {
  const expected = fs.readFileSync(notesSource, "utf8");
  for (const copy of notesCopies) {
    if (fs.readFileSync(copy.file, "utf8") !== expected) missing.push(`${copy.label} differs from lib/notes.js`);
  }
}

if (missing.length) {
  console.error(`Release audit failed: ${missing.length} problem(s)`);
  for (const item of missing.slice(0, 80)) console.error(`  ${item}`);
  process.exit(1);
}

console.log(JSON.stringify({
  ok: true,
  books: CATALOGUE.length,
  units: CATALOGUE.reduce((n, b) => n + (b.units?.length || 0), 0),
  authors: authors.size,
  readerClientAssets: READER_CLIENT_ASSETS.length,
  notesCopies: notesCopies.length,
}));
