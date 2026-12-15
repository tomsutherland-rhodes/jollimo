// THE SHELF — three sections: Poetry, Plays, Prose.
//
// Each cover is a colour, a motif and three lines of type. The section a book sits in comes from its genre, which the
// ingester records from the book itself. Adding a book is one entry in `designs`; the shelves fill themselves.

import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = "C:/Users/south/Documents/40 Tooling/4 Websites/Passage Reading";
const REPO = "C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/coming-soon";

const designs = {
  "100-poems": {
    cls: "anthology", genre: "poetry",
    a: "#2a3140", b: "#10141c", on: "#eef1f4", edge: "rgba(210,190,150,.32)", motif: "#d8c79a",
    title: "100<br>Consequential<br>Poems", author: "Various", year: "2026",
    art: `<path d="M56 34 L144 34 L144 96 L56 96 Z" /><path d="M68 34 L68 96 M80 46 L132 46 M80 60 L132 60 M80 74 L116 74" opacity=".45" />`,
  },
  "merchant-of-venice": {
    cls: "mer", genre: "play",
    a: "#3a2c18", b: "#1b1308", on: "#f1e6cd", edge: "rgba(220,190,120,.34)", motif: "#d9c084",
    title: "The Merchant<br>of Venice", author: "William Shakespeare", year: "1600",
    art: `<path d="M62 40 L138 40 L138 84 L62 84 Z" /><path d="M62 52 L138 52 M62 72 L138 72" opacity=".4" /><path d="M88 84 L88 96 M112 84 L112 96" opacity=".5" />`,
  },
  "romeo-and-juliet": {
    cls: "rom",
    a: "#43121c", b: "#1e070c", on: "#f4e2e2", edge: "rgba(230,150,150,.32)", motif: "#d99a9a", genre: "play",
    title: "Romeo and<br>Juliet", author: "William Shakespeare", year: "1597",
    art: `<path d="M100 24 L100 96" /><path d="M78 40 Q100 52 78 64 Q100 76 78 88" opacity=".6" /><path d="M122 40 Q100 52 122 64 Q100 76 122 88" opacity=".6" />`,
  },
  "midsummer": {
    cls: "mid", genre: "play",
    a: "#2f3a24", b: "#151c10", on: "#eef0dd", edge: "rgba(190,205,150,.32)", motif: "#b9c98f",
    title: "A Midsummer<br>Night's Dream", author: "William Shakespeare", year: "1600",
    art: `<path d="M100 30 C70 30 56 52 56 66 C56 84 74 96 100 96 C126 96 144 84 144 66 C144 52 130 30 100 30 Z" /><path d="M78 62 L88 62 M112 62 L122 62" /><path d="M84 80 Q100 90 116 80" opacity=".55" />`,
  },
  "to-his-coy-mistress": {
    cls: "coy",
    a: "#4a2334", b: "#241019", on: "#f2e3e9", edge: "rgba(230,170,190,.32)", motif: "#d9a3b5", genre: "poetry",
    title: "To His Coy Mistress", author: "Andrew Marvell", year: "1681",
    art: `<path d="M62 44 Q100 24 138 44" /><path d="M62 64 Q100 44 138 64" opacity=".55" /><path d="M70 88 L130 88" opacity=".4" />`,
  },
  "acquainted-with-the-night": {
    cls: "night", genre: "poetry",
    a: "#1f2a33", b: "#0d1216", on: "#e4edf1", edge: "rgba(150,180,195,.3)", motif: "#8fb0bf",
    title: "Acquainted with the Night", author: "Robert Frost", year: "1928",
    art: `<path d="M46 78 L154 78" /><circle cx="118" cy="40" r="14" /><path d="M64 78 L64 96 M136 78 L136 96" opacity=".4" />`,
  },
  "certain-slant-of-light": {
    cls: "slant",
    a: "#3a3350", b: "#1b1728", on: "#ece7f5", edge: "rgba(190,180,230,.34)", motif: "#b7aede", genre: "poetry",
    title: "There's a certain Slant of light", author: "Emily Dickinson", year: "1891",
    art: `<path d="M46 34 L154 34" /><path d="M154 34 L92 96" /><path d="M60 50 L140 50" opacity=".35" />`,
  },
  "putting-in-the-seed": {
    cls: "seed", genre: "poetry",
    a: "#243a26", b: "#101c12", on: "#e6f0e2", edge: "rgba(160,200,150,.34)", motif: "#9fc49a",
    title: "Putting in the Seed", author: "Robert Frost", year: "1916",
    art: `<path d="M100 92 L100 58" /><path d="M100 66 Q82 54 80 38 M100 66 Q118 54 120 38" /><path d="M76 92 L124 92" opacity=".45" />`,
  },
  "nothing-gold-can-stay": {
    cls: "gold",
    a: "#4a3a1c", b: "#241b0c", on: "#f3e7c8", edge: "rgba(214,178,86,.42)", motif: "#e2c06a", genre: "poetry",
    title: "Nothing Gold Can Stay", author: "Robert Frost", year: "1923",
    art: `<path d="M100 96 L100 52" /><path d="M100 64 Q76 56 66 36 M100 64 Q124 56 134 36" /><path d="M100 78 Q80 72 74 56 M100 78 Q120 72 126 56" opacity=".55" />`,
  },
  "anecdote-of-the-jar": {
    cls: "jar", genre: "poetry",
    a: "#2e3a45", b: "#141b21", on: "#e8eef2", edge: "rgba(160,190,205,.34)", motif: "#9fc0cf",
    title: "Anecdote of the Jar", author: "Wallace Stevens", year: "1919",
    art: `<path d="M78 40 L78 84 Q78 92 88 92 L112 92 Q122 92 122 84 L122 40 Z" /><path d="M74 40 L126 40" /><path d="M84 56 L116 56" opacity=".4" />`,
  },
  "ozymandias": {
    cls: "ozy",
    a: "#4a3b2a", b: "#241d14", on: "#efe4cc", edge: "rgba(214,178,86,.36)", motif: "#d6b256", genre: "poetry",
    title: "Ozymandias", author: "Percy Bysshe Shelley", year: "1818",
    art: `<path d="M70 88 L78 44 L88 44 L96 88 M92 88 L100 48 L112 48 L120 88" /><path d="M56 96 L144 96" opacity=".5" />`,
  },
  frankenstein: {
    cls: "frank", genre: "prose",
    title: "Frankenstein;<br>or, The Modern<br>Prometheus", author: "Mary Shelley", year: "1818",
    a: "#12332a", b: "#071a14", on: "#f1e8d2", edge: "rgba(214,178,86,.4)", motif: "#d6b256",
    art: `<path d="M100 4 L96 34 L104 52 L94 74 L102 96 L98 116" /><path d="M60 30 L76 44 M140 30 L124 44 M72 84 L88 72 M128 84 L112 72" opacity=".45" />`,
  },
  dracula: {
    cls: "drac", genre: "prose",
    title: "Dracula", author: "Bram Stoker", year: "1897",
    a: "#4a1017", b: "#1b0508", on: "#f2e3d6", edge: "rgba(242,227,214,.3)", motif: "#e8dcc9",
    art: `<path d="M100 30 L88 40 L76 36 L62 46 L44 44 L52 56 L40 64 L62 66 L74 60 L86 66 L100 94 L114 66 L126 60 L138 66 L160 64 L148 56 L156 44 L138 46 L124 36 L112 40 Z" />`,
  },
  jekyll: {
    cls: "jek", genre: "prose",
    title: "The Strange Case of Dr Jekyll and Mr Hyde", author: "R. L. Stevenson", year: "1886",
    a: "#22213d", b: "#55492a", on: "#efeadb", edge: "rgba(239,234,219,.28)", motif: "#d9c98a",
    art: `<rect x="52" y="26" width="96" height="68" /><path d="M100 26 L100 94" /><path d="M52 60 L148 60" opacity=".3" />`,
  },
  "dorian-gray": {
    cls: "dor", genre: "prose",
    title: "The Picture of Dorian Gray", author: "Oscar Wilde", year: "1890",
    a: "#3a1b3f", b: "#201024", on: "#f0e6ef", edge: "rgba(214,178,86,.34)", motif: "#cfa95a",
    art: `<rect x="58" y="20" width="84" height="80" /><rect x="68" y="30" width="64" height="60" opacity=".4" /><path d="M88 74 C92 64 108 64 112 74" opacity=".7" />`,
  },
  "dolls-house": {
    cls: "doll", genre: "play",
    title: "A Doll's House", author: "Henrik Ibsen", year: "1879",
    a: "#1d2a26", b: "#0a1210", on: "#e9f0ea", edge: "rgba(233,240,234,.24)", motif: "#8fb8a6",
    art: `<path d="M74 100 L74 34 L126 34 L126 100" /><path d="M74 34 L100 18 L126 34" /><circle cx="116" cy="70" r="2.5" /><path d="M60 100 L140 100" opacity=".35" />`,
  },
  "sherlock-holmes": {
    cls: "sherl", genre: "prose",
    title: "The Adventures of<br>Sherlock Holmes", author: "Arthur Conan Doyle", year: "1892",
    a: "#2a2118", b: "#100c08", on: "#f1e9dc", edge: "rgba(241,233,220,.24)", motif: "#c9a878",
    art: `<circle cx="92" cy="56" r="26" /><path d="M111 75 L134 96" /><path d="M84 56 L88 48 L96 48 L100 56" opacity=".6" />`,
  },
  "pride-and-prejudice": {
    cls: "pride", genre: "prose",
    title: "Pride and<br>Prejudice", author: "Jane Austen", year: "1813",
    a: "#33182a", b: "#120810", on: "#f2e4ec", edge: "rgba(242,228,236,.24)", motif: "#c98fae",
    art: `<path d="M78 96 C78 62 88 38 100 22 C112 38 122 62 122 96" /><path d="M100 22 L100 96" opacity=".4" /><path d="M64 96 L136 96" opacity=".35" />`,
  },
  "tale-of-two-cities": {
    cls: "tale", genre: "prose",
    title: "A Tale of<br>Two Cities", author: "Charles Dickens", year: "1859",
    a: "#1a2436", b: "#080c14", on: "#e7edf6", edge: "rgba(231,237,246,.24)", motif: "#8aa6cc",
    art: `<path d="M74 100 L74 48 L86 48 L86 100" /><path d="M114 100 L114 34 L126 34 L126 100" /><path d="M60 100 L140 100" opacity=".35" /><path d="M86 64 L114 64" opacity=".25" />`,
  },
  alice: {
    cls: "alice", genre: "prose",
    title: "Alice's Adventures<br>in Wonderland", author: "Lewis Carroll", year: "1865",
    a: "#241d3a", b: "#0b0914", on: "#ece7f7", edge: "rgba(236,231,247,.24)", motif: "#a99bd8",
    art: `<circle cx="100" cy="62" r="30" /><path d="M100 62 L100 42" /><path d="M100 62 L114 72" /><path d="M92 22 L108 22" opacity=".5" />`,
  },
  "modest-proposal": {
    cls: "modest", genre: "prose",
    title: "A Modest<br>Proposal", author: "Jonathan Swift", year: "1729",
    a: "#2a2a1c", b: "#11110a", on: "#f0efe0", edge: "rgba(240,239,224,.24)", motif: "#c2bf86",
    art: `<path d="M76 30 L124 30 L124 92 L76 92 Z" /><path d="M76 52 L124 52" opacity=".4" /><path d="M84 66 L112 66" opacity=".3" /><path d="M84 76 L104 76" opacity=".3" />`,
  },
  gatsby: {
    cls: "gats", genre: "prose",
    title: "The Great Gatsby", author: "F. Scott Fitzgerald", year: "1925",
    a: "#101b2e", b: "#05080f", on: "#e9eef6", edge: "rgba(233,238,246,.24)", motif: "#69d2a4",
    art: `<circle cx="150" cy="42" r="7" /><path d="M126 96 L100 84 L74 96" /><path d="M100 84 L100 62" stroke-dasharray="3 5" opacity=".6" /><path d="M40 108 L160 108" opacity=".35" />`,
  },
  hamlet: {
    cls: "ham", genre: "play",
    title: "Hamlet,<br>Prince of Denmark", author: "William Shakespeare", year: "1603",
    a: "#1d1b2a", b: "#0a0912", on: "#ece8f0", edge: "rgba(236,232,240,.26)", motif: "#b9a7d6",
    art: `<path d="M100 16 L100 92" /><path d="M92 26 L108 26" /><path d="M88 92 L112 92" /><path d="M82 40 L118 40" opacity=".5" />`,
  },
  macbeth: {
    cls: "mac", genre: "play",
    title: "Macbeth", author: "William Shakespeare", year: "1606",
    a: "#2a1418", b: "#0d0608", on: "#f0e4e6", edge: "rgba(240,228,230,.24)", motif: "#c76b5a",
    art: `<path d="M70 84 L100 52 L130 84" /><path d="M100 52 L100 24" /><path d="M84 34 L116 34" opacity=".5" /><path d="M64 92 L136 92" opacity=".4" />`,
  },
  "leaves-of-grass": {
    cls: "leaf", genre: "poetry",
    title: "Leaves of Grass", author: "Walt Whitman", year: "1855",
    a: "#1b2a1c", b: "#0a120b", on: "#e9f0e4", edge: "rgba(233,240,228,.24)", motif: "#a8c98a",
    art: `<path d="M84 104 C84 70 90 44 104 24" /><path d="M120 104 C118 74 112 52 100 30" opacity=".7" /><path d="M70 104 C72 82 78 64 88 50" opacity=".45" />`,
  },
};

const books = [];
for (const slug of readdirSync(join(ROOT, "books"))) {
  const file = join(ROOT, "books", slug, "units.json");
  if (!existsSync(file)) continue;
  const book = JSON.parse(readFileSync(file, "utf8"));
  books.push({ slug, genre: book.genre || "prose", units: book.units, title: book.title, author: book.author, year: book.year, addition: Boolean(book.addition), parts: book.presentation ? book.presentation.parts : 0 });
}

const ORDER = { poetry: ["leaves-of-grass"], play: ["hamlet", "macbeth", "midsummer", "romeo-and-juliet", "merchant-of-venice", "dolls-house"], prose: ["frankenstein", "dracula", "jekyll", "dorian-gray", "gatsby", "pride-and-prejudice", "tale-of-two-cities", "alice", "sherlock-holmes", "modest-proposal"] };
const ORDER_FILE = join(REPO, "shelf-order.json");
let override = null;
try { override = JSON.parse(readFileSync(ORDER_FILE, "utf8")); } catch { override = null; }
// slugs listed in the override come first in that order; everything else keeps the default order behind them
const arrange = (list, slugs) => {
  if (!Array.isArray(slugs) || !slugs.length) return list;
  const position = new Map(slugs.map((slug, index) => [slug, index]));
  return [...list].sort((a, b) =>
    (position.has(a.slug) ? position.get(a.slug) : 1000) - (position.has(b.slug) ? position.get(b.slug) : 1000));
};

const SECTIONS = [
  { key: "poetry", label: "Poetry" },
  { key: "play", label: "Plays" },
  { key: "prose", label: "Prose" },
];

const byGenre = (genre) => {
  const order = (override && Array.isArray(override.books?.[genre]) && override.books[genre].length) ? override.books[genre] : (ORDER[genre] || []);
  return books
    .filter((book) => book.genre === genre)
    .sort((a, b) => (order.indexOf(a.slug) === -1 ? 99 : order.indexOf(a.slug)) - (order.indexOf(b.slug) === -1 ? 99 : order.indexOf(b.slug)));
};


// one card per poet; class names reuse palettes already defined for their poems
const POETS = [
  { slug: "andrew-marvell", name: "Andrew Marvell", cls: "coy", year: "1621–1678", art: `<path d="M62 44 Q100 24 138 44" /><path d="M62 64 Q100 44 138 64" opacity=".55" /><path d="M70 88 L130 88" opacity=".4" />` },
  { slug: "percy-bysshe-shelley", name: "Percy Bysshe Shelley", cls: "ozy", year: "1792–1822", art: `<path d="M70 88 L78 44 L88 44 L96 88 M92 88 L100 48 L112 48 L120 88" /><path d="M56 96 L144 96" opacity=".5" />` },
  { slug: "walt-whitman", name: "Walt Whitman", cls: "leaf", year: "1819–1892", art: `<path d="M100 96 L100 34 M100 60 Q74 52 66 30 M100 60 Q126 52 134 30 M100 78 Q78 72 70 52 M100 78 Q122 72 130 52" />` },
  { slug: "emily-dickinson", name: "Emily Dickinson", cls: "slant", year: "1830–1886", art: `<path d="M46 34 L154 34" /><path d="M154 34 L92 96" /><path d="M60 50 L140 50" opacity=".35" />` },
  { slug: "thomas-hardy", name: "Thomas Hardy", cls: "leaf", year: "1840–1928", art: `<path d="M100 96 L100 40 M100 56 Q78 48 68 30 M100 68 Q124 60 134 40" /><path d="M64 96 L136 96" opacity=".35" />` },
  { slug: "gerard-manley-hopkins", name: "Gerard Manley Hopkins", cls: "night", year: "1844–1889", art: `<path d="M70 84 Q70 46 100 34 Q130 46 130 84" /><path d="M84 84 L84 58 M100 84 L100 50 M116 84 L116 58" opacity=".6" /><path d="M56 94 L144 94" opacity=".35" />` },
  { slug: "paul-laurence-dunbar", name: "Paul Laurence Dunbar", cls: "seed", year: "1872–1906", art: `<path d="M74 92 Q100 62 126 92" /><path d="M100 62 L100 30" /><path d="M86 44 Q100 52 114 44" opacity=".6" />` },
  { slug: "robert-frost", name: "Robert Frost", cls: "gold", year: "1874–1963", art: `<path d="M100 96 L100 52" /><path d="M100 64 Q76 56 66 36 M100 64 Q124 56 134 36" />` },
  { slug: "wallace-stevens", name: "Wallace Stevens", cls: "jar", year: "1879–1955", art: `<path d="M78 40 L78 84 Q78 92 88 92 L112 92 Q122 92 122 84 L122 40 Z" /><path d="M74 40 L126 40" />` },
];
const authorSlug = (name) => String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const KNOWN_POETS = new Map(POETS.map((poet) => [poet.name, poet]));
const GENERIC_COVERS = [
  { cls: "night", art: '<path d="M64 92 L64 34 L136 34 L136 92" /><path d="M80 52 L120 52 M80 66 L120 66 M80 80 L108 80" opacity=".45" />' },
  { cls: "jar", art: '<path d="M78 42 L78 84 Q78 92 88 92 L112 92 Q122 92 122 84 L122 42 Z" /><path d="M74 42 L126 42" /><path d="M86 58 L114 58" opacity=".4" />' },
  { cls: "slant", art: '<path d="M48 36 L152 36" /><path d="M152 36 L92 94" /><path d="M62 52 L138 52" opacity=".35" />' },
  { cls: "seed", art: '<path d="M100 92 L100 54" /><path d="M100 62 Q80 50 78 34 M100 62 Q120 50 122 34" /><path d="M74 92 L126 92" opacity=".4" />' },
  { cls: "gold", art: '<path d="M100 94 L100 50" /><path d="M100 62 Q76 54 66 34 M100 62 Q124 54 134 34" opacity=".7" />' },
  { cls: "coy", art: '<path d="M62 44 Q100 24 138 44" /><path d="M62 64 Q100 44 138 64" opacity=".5" /><path d="M70 88 L130 88" opacity=".4" />' },
];
const AUTHORS = [...new Set(books.filter((book) => book.genre === "poetry" && book.author).map((book) => book.author))]
  .sort((a, b) => a.localeCompare(b))
  .map((name, index) => {
    const known = KNOWN_POETS.get(name);
    if (known) return { ...known, name };
    const generic = GENERIC_COVERS[index % GENERIC_COVERS.length];
    return { slug: authorSlug(name), name, cls: generic.cls, year: "public domain", art: generic.art };
  });
const poetCards = () => AUTHORS.map((poet) => {
  const count = books.filter((book) => book.genre === "poetry" && (book.author || "").toLowerCase().replace(/[^a-z]+/g, "-").startsWith(poet.slug.split("-")[1])).length;
  const works = books.filter((book) => book.genre === "poetry").filter((book) => (book.author || "") === poet.name);
  const n = works.reduce((sum, work) => sum + ((work.units && work.units.length) || 1), 0);
  const nameParts = poet.name.replace(/,/g, "").split(/\s+/);
  let surname = nameParts.pop();
  if (/^(Sr\.|Jr\.|II|III|IV)$/i.test(surname)) surname = nameParts.pop();
  const collectionTitle = `${surname}: Poems`;
  return `      <a class="book live ${poet.cls}" href="/poets/${poet.slug}/">
      <div class="cover" data-spine="${poet.name}">
        <div>
          <div class="t">${collectionTitle}</div>
          <div class="a">${poet.name}</div>
        </div>
        <div class="mark" aria-hidden="true"><svg viewBox="0 0 200 120" fill="none" stroke-width="1.3">${poet.art}</svg></div>
        <div class="y">${n} ${n === 1 ? "poem" : "poems"}</div>
      </div>
      <div class="label"><span>Open</span><span class="state">${poet.year}</span></div>
    </a>`;
}).join("\n");

const card = (book) => {
  const design = designs[book.slug];
  if (!design) return "";
  const live = Boolean(book.units && book.units.length);
  const tag = live ? "a" : "div";
  // one poem is one page: the card opens the poem, not a contents page with a single line on it
  const target = book.genre === "poetry" && book.units.length === 1 ? `/${book.slug}/chapter-01.html` : `/${book.slug}/`;
  const attrs = live ? `href="${target}"` : `aria-disabled="true"`;
  const label = live ? "Open" : "Not ready yet";
  const acts = book.units.filter((unit) => /^act\b/i.test(unit.title)).length;
  const noun = book.genre === "poetry"
    ? (book.units.length === 1 ? "poem" : "poems")
    : book.genre === "play"
      ? (acts > book.units.length / 2 ? "acts" : "scenes")
      : book.units.length === 1 ? "text" : "chapters";
  const state = live ? (book.parts ? `${book.parts} parts` : `${book.units.length} ${noun}`) : design.year;
  const mark = book.addition ? ` · addition` : "";
  return `      <${tag} class="book ${live ? "live " : ""}${design.cls}" ${attrs}>
      <div class="cover" data-spine="${design.author}">
        <div>
          <div class="t">${design.title}</div>
          <div class="a">${design.author}</div>
        </div>
        <div class="mark" aria-hidden="true"><svg viewBox="0 0 200 120" fill="none" stroke-width="1.3">${design.art}</svg></div>
        <div class="y">${design.year}</div>
      </div>
      <div class="label"><span>${label}</span><span class="state">${state}${mark}</span></div>
      </${tag}>`;
};

const authorCard = (author, list, kind) => {
  const design = designs[list[0].slug];
  if (!design) return "";
  const slug = author.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const parts = author.replace(/,/g, "").split(/\s+/);
  let surname = parts.pop();
  if (/^(Sr\.|Jr\.|II|III|IV)$/i.test(surname)) surname = parts.pop();
  const noun = kind === "prose" ? "novel" : "play";
  const collection = `${surname}: ${noun === "novel" ? "Novels" : "Plays"}`;
  return `      <a class="book live ${design.cls}" href="/writers/${slug}/">
      <div class="cover" data-spine="${author}">
        <div>
          <div class="t">${collection}</div>
          <div class="a">${author}</div>
        </div>
        <div class="mark" aria-hidden="true"><svg viewBox="0 0 200 120" fill="none" stroke-width="1.3">${design.art}</svg></div>
        <div class="y">${list.length} ${noun}${list.length === 1 ? "" : "s"}</div>
      </div>
      <div class="label"><span>Open</span><span class="state">${list.length} ${noun}${list.length === 1 ? "" : "s"}</span></div>
    </a>`;
};

const groupedCards = (kind) => {
  const groups = new Map();
  for (const book of byGenre(kind)) {
    const author = book.author || "Anonymous";
    if (!groups.has(author)) groups.set(author, []);
    groups.get(author).push(book);
  }
  return [...groups].map(([author, list]) => authorCard(author, list, kind)).filter(Boolean).join("\n");
};

const shelf = SECTIONS.map(({ key, label }) => {
  const list = byGenre(key);
    const body = key === "poetry" ? poetCards() : key === "play" ? groupedCards("play") : key === "prose" ? groupedCards("prose") : list.map(card).filter(Boolean).join("\n");
  if (!list.length) return "";
  return `  <section class="shelf-section">
    <div class="shelf-head"><p class="k">${label}</p><span></span></div>
    <div class="shelf">
${body}
    </div>
  </section>`;
})
  .filter(Boolean)
  .join("\n\n");

const ANTHOLOGY_PALETTE = "  .anthology { --a: #2a3140; --b: #10141c; --on: #eef1f4; --edge: rgba(210,190,150,.32); --motif: #d8c79a; }";

const palette = books
  .map((book) => {
    const d = designs[book.slug];
    if (!d) return "";
    return `  .${d.cls} { --a: ${d.a}; --b: ${d.b}; --on: ${d.on}; --edge: ${d.edge}; --motif: ${d.motif}; }`;
  })
  .filter(Boolean)
  .join("\n") + "\n" + ANTHOLOGY_PALETTE;

  writeFileSync(join(ROOT, "shelf-data.json"), JSON.stringify({
  generatedAt: new Date().toISOString(),
  sections: {
    poets: AUTHORS.map((poet) => ({ slug: poet.slug, title: poet.name, note: poet.year })),
    play: byGenre("play").map((book) => ({ slug: book.slug, title: book.title })),
    prose: byGenre("prose").map((book) => ({ slug: book.slug, title: book.title })),
  },
  manual: Boolean(override),
}, null, 2));

const escHtml = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));

const writerPage = (author, list, kind) => {
  const slug = author.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const noun = kind === "prose" ? "novel" : "play";
  const role = kind === "prose" ? "novelist" : "playwright";
  const works = list.map((book) => `      <li><a href="/${book.slug}/"><span>${escHtml(book.title)}</span><span class="w3">${escHtml(book.year || designs[book.slug]?.year || "")}</span></a></li>`).join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(author)} — Jollimo</title>
<meta name="description" content="${escHtml(author)}, ${role} on Jollimo. ${list.length} public-domain ${noun}${list.length === 1 ? "" : "s"}.">
<link rel="stylesheet" href="/reader/reading.css"><script data-jollimo-theme>(function(){try{var s=localStorage.getItem("jollimo-theme");var t=(s==="dark"||s==="light")?s:(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script><link rel="stylesheet" href="/theme.css" data-jollimo-theme-css><link rel="icon" href="/icon.svg"></head><body><a class="brand-bar" href="/" aria-label="Jollimo home"><svg viewBox="0 0 52 52" fill="none" aria-hidden="true"><rect x="2" y="2" width="48" height="48" rx="13" fill="#4c1d95"/><path d="M31 12v20a5 5 0 0 1-10 0" stroke="#f8f5ee" stroke-width="5" stroke-linecap="round"/><path d="M31 12h7v9l-3.5-2.6L31 21z" fill="#f8f5ee"/></svg><span class="brand-word">jollimo<span class="brand-dot">.</span></span></a>
<div class="frame">
  <header class="top"><a href="/" style="color:inherit">the shelf</a><span>${role}</span></header>
  <section class="unit" style="grid-column:1/-1">
    <p class="kicker">${role} &middot; ${list.length} ${noun}${list.length === 1 ? "" : "s"}</p>
    <h1>${escHtml(author)}</h1>
    <p class="dateline">${list.length} ${noun}${list.length === 1 ? "" : "s"} &middot; public domain</p>
    <p class="lede">The ${noun}${list.length === 1 ? "" : "s"} by ${escHtml(author)} on this shelf.</p>
    <ol class="toc">
${works}
    </ol>
  </section>
</div>
<footer class="sitefoot"><div class="sitefoot-inner" style="max-width:700px">
  <a class="sitefoot-link" href="/">← the books</a>
  <span class="sitefoot-mark">jollimo · a reading shelf</span>
  <a class="sitefoot-link" href="/privacy">what Jollimo keeps</a>
</div></footer>
<script src="/theme.js" defer data-jollimo-theme-js></script>
</body></html>
`;
};

for (const kind of ["play", "prose"]) {
  const groups = new Map();
  for (const book of byGenre(kind)) {
    const author = book.author || "Anonymous";
    if (!groups.has(author)) groups.set(author, []);
    groups.get(author).push(book);
  }
  for (const [author, list] of groups) {
    const slug = author.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const dir = join(REPO, "writers", slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), writerPage(author, list, kind), "utf8");
  }
}

const path = join(REPO, "index.html");
  let html = readFileSync(path, "utf8");

  // explicit markers: everything between them is the shelf, and nothing else may be. Without this the boundary was a
  // <div class="shelf"> that disappeared the moment the page held sections, and every run nested another layer.
  const START = "<!-- SHELF:START -->";
  const END = "<!-- SHELF:END -->";
  if (!html.includes(START) || !html.includes(END)) {
    const from = html.search(/  <section class="shelf-section">|  <div class="shelf">/);
    const to = html.indexOf("  <footer", from === -1 ? 0 : from);
    if (from === -1 || to === -1) {
      console.log("MISS: shelf boundaries");
      process.exit(1);
    }
    html = html.slice(0, from) + START + "\n" + END + "\n" + html.slice(to);
  }
  const markStart = html.indexOf(START) + START.length;
  const markEnd = html.indexOf(END);
  html = html.slice(0, markStart) + "\n" + shelf + "\n" + html.slice(markEnd);

// replace whatever per-book palette block is there with the generated one
html = html.replace(/(  \.[a-z0-9-]+ \{ --a: [^}]*\}\n?)+/, palette + "\n");
if (!html.includes(".leaf {")) {
  html = html.replace(/(\.jek \.cover \{ background:[^\n]*\n)/, `$1${palette}\n`);
}

// three sections, each a shelf of its own
if (!html.includes(".shelf-section")) {
  html = html.replace(
    `  .shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 24px; margin-top: 42px; }`,
    `  .shelf-section + .shelf-section { margin-top: 54px; }
  .shelf-head { display: flex; align-items: center; gap: 14px; margin: 0 0 18px; }
  .shelf-head .k { margin: 0; }
  .shelf-head span { flex: 1; height: 1px; background: var(--rule); }
  .shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 24px; }`,
  );
}

writeFileSync(path, html, "utf8");

for (const { key, label } of SECTIONS) {
  const list = byGenre(key);
  console.log(`${label}: ${list.length} book(s) — ${list.map((b) => b.slug).join(", ")}`);
}
