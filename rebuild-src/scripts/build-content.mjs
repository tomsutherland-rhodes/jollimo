import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const SOURCE = process.env.JOLLIMO_BOOKS;
const OUT = process.env.JOLLIMO_CONTENT_OUT || "src/data/books.json";
const notesPath = "src/data/notes.local.json";
if (!existsSync(notesPath)) writeFileSync(notesPath, JSON.stringify({ people: {}, notes: [] }, null, 2));
if (!SOURCE) throw new Error("Set JOLLIMO_BOOKS to the directory containing book folders.");

const slugToGenre = { poetry: "Poetry", play: "Plays", prose: "Prose" };

// Same work, two source records. Skip the duplicate record; the canonical slug is kept.
// These are not title collisions: A Book / Dawn / Hope / Sunset etc. are genuinely different poems.
const DUPLICATE_SLUGS = {
  "poem-andrew-marvell-to-his-coy-mistress": "to-his-coy-mistress",
  "hope": "poem-emily-dickinson-hope-is-the-thing-with-feathers",
  "poem-gerard-manley-hopkins-god-s-grandeur": "gods-grandeur",
  "poem-emily-dickinson-i-m-nobody-who-are-you": "im-nobody",
  "poem-percy-bysshe-shelley-ozymandias": "ozymandias",
  "poem-thomas-hardy-the-darkling-thrush": "darkling-thrush",
  "poem-emily-dickinson-because-i-could-not-stop-for-death": "because-i-could-not-stop",
  "theres-a-certain-slant-of-light": "certain-slant-of-light",
};

const blocksOf = (text, genre) => {
  const blocks = String(text || "").replace(/\r/g, "").split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  return blocks.map((block) => ({
    kind: genre === "poetry" || genre === "play" ? "stanza" : "paragraph",
    lines: block.split("\n").map((line) => line.trim()).filter(Boolean),
  }));
};

const books = [];
const skipped = [];
for (const dir of readdirSync(SOURCE, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const path = join(SOURCE, dir.name, "units.json");
  if (!existsSync(path)) continue;
  const raw = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
  const slug = raw.slug || dir.name;
  if (DUPLICATE_SLUGS[slug]) {
    skipped.push({ duplicate: slug, canonical: DUPLICATE_SLUGS[slug] });
    continue;
  }
  const genre = raw.genre || "prose";
  books.push({
    slug,
    title: raw.title || dir.name,
    author: raw.author || "Unknown",
    year: raw.year ?? null,
    genre,
    section: slugToGenre[genre] || "Other",
    lazyWords: raw.lazyWords === true,
    source: raw.source || "",
    units: (raw.units || []).map((unit, index) => ({
      index: index + 1,
      title: unit.title || `Chapter ${index + 1}`,
      text: unit.text || "",
      blocks: blocksOf(unit.text, genre),
      words: Number(unit.words) || 0,
      lines: Number(unit.lines) || 0,
    })),
  });
}

books.sort((a, b) => a.section.localeCompare(b.section) || a.title.localeCompare(b.title));
mkdirSync("src/data", { recursive: true });
writeFileSync(OUT, JSON.stringify(books, null, 2), "utf8");
const units = books.reduce((sum, book) => sum + book.units.length, 0);
console.log(JSON.stringify({ books: books.length, units, skipped }));
