// Re-import Kamala: A Story of Hindu Life from the clean Scalar Lehigh text.
// Re-chunks the clean text into the existing 12-part structure, replacing
// the OCR-corrupted units. Drops the Google Books boilerplate and the
// "Printed by..." colophon. Regenerates text/blocks/words/lines in books.json.
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const BOOKS = fileURLToPath(new URL("../src/data/books.json", import.meta.url));
const CLEAN = fileURLToPath(new URL("./kamala-clean.txt", import.meta.url));
const SLUG = "kamala-a-story-of-hindu-life";

const books = JSON.parse(fs.readFileSync(BOOKS, "utf8"));
const book = books.find((b) => b.slug === SLUG);
if (!book) throw new Error("Kamala book not found");

const raw = fs.readFileSync(CLEAN, "utf8").replace(/\r\n/g, "\n");

// Split into paragraphs on blank lines; trim; drop empties.
let paras = raw.split(/\n{2,}/).map((p) => p.replace(/\n/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);

// Drop the trailing colophon.
while (paras.length && /^Printed by Srinivasa/i.test(paras[paras.length - 1])) paras.pop();

const words = (s) => (s.match(/\S+/g) || []).length;

// Split oversized paragraphs at sentence boundaries so blocks stay readable.
function splitLongParas(paras, maxWords = 300) {
  const out = [];
  for (const p of paras) {
    if (words(p) <= maxWords) { out.push(p); continue; }
    const sentences = p.split(/(?<=[.!?"'’])\s+(?=["'’A-Z])/);
    let cur = "";
    for (const s of sentences) {
      const joined = cur ? cur + " " + s : s;
      if (cur && words(joined) > maxWords) { out.push(cur.trim()); cur = s; }
      else cur = joined;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

const blocks = splitLongParas(paras);
const total = blocks.reduce((n, p) => n + words(p), 0);

// 11 full parts ~5600 words + final part = remainder.
const N = 12;
const FULL = 11;
const target = Math.floor(total * FULL / 12 / FULL); // ~ words per full part
const parts = [];
let cur = [];
let curWords = 0;
for (const p of blocks) {
  const w = words(p);
  if (parts.length < FULL && cur.length && curWords + w > target) {
    parts.push(cur);
    cur = [];
    curWords = 0;
  }
  cur.push(p);
  curWords += w;
}
if (cur.length) parts.push(cur);
while (parts.length > N) {
  const last = parts.pop();
  parts[parts.length - 1] = parts[parts.length - 1].concat(last);
}

const units = book.units;
if (units.length !== N) {
  console.warn(`expected ${N} units, found ${units.length}`);
}

for (let i = 0; i < N && i < units.length; i++) {
  const ps = parts[i] || [];
  const text = ps.join("\n\n");
  const blocks = ps.map((line) => ({ kind: "paragraph", lines: [line] }));
  const unit = units[i];
  unit.text = text;
  unit.blocks = blocks;
  unit.words = words(text);
  unit.lines = blocks.length;
  const carets = (text.match(/\^/g) || []).length;
  console.log(
    `Part ${unit.index}: words=${unit.words} blocks=${unit.lines} carets=${carets} | ${ps[0] ? ps[0].slice(0, 60) : ""}`
  );
}

fs.writeFileSync(BOOKS, JSON.stringify(books, null, 2) + "\n", "utf8");
const newTotal = book.units.reduce((n, u) => n + u.words, 0);
console.log(`\nTOTAL: ${newTotal} words (was clean ${total})`);
