// THE SHELF — three sections: Poetry, Plays, Prose.
//
// Each cover is a colour, a motif and three lines of type. The section a book sits in comes from its genre, which the
// ingester records from the book itself. Adding a book is one entry in `designs`; the shelves fill themselves.

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "C:/Users/south/Documents/40 Tooling/4 Websites/Passage Reading";
const REPO = "C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/coming-soon";

const designs = {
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
  "turn-of-the-screw": {
    cls: "screw", genre: "prose",
    title: "The Turn of the Screw", author: "Henry James", year: "1898",
    a: "#123029", b: "#08120f", on: "#e8efe9", edge: "rgba(232,239,233,.26)", motif: "#9fc2ae",
    art: `<path d="M100 24a52 52 0 1 0 52 52a40 40 0 1 1-40-40a28 28 0 1 0 28 28a18 18 0 1 1-18-18" />`,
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
books.push({ slug: "frankenstein", genre: "prose", units: new Array(28).fill({}), title: "Frankenstein; or, The Modern Prometheus", author: "Mary Shelley", year: 1818 });

for (const slug of readdirSync(join(ROOT, "books"))) {
  const file = join(ROOT, "books", slug, "units.json");
  if (!existsSync(file)) continue;
  const book = JSON.parse(readFileSync(file, "utf8"));
  books.push({ slug, genre: book.genre || "prose", units: book.units, title: book.title, author: book.author, year: book.year });
}

const ORDER = { poetry: ["leaves-of-grass"], play: ["hamlet", "macbeth", "midsummer", "romeo-and-juliet", "merchant-of-venice"], prose: ["frankenstein", "dracula", "jekyll", "dorian-gray", "turn-of-the-screw", "gatsby"] };
const SECTIONS = [
  { key: "poetry", label: "Poetry" },
  { key: "play", label: "Plays" },
  { key: "prose", label: "Prose" },
];

const byGenre = (genre) => {
  const order = ORDER[genre] || [];
  return books
    .filter((book) => book.genre === genre)
    .sort((a, b) => (order.indexOf(a.slug) === -1 ? 99 : order.indexOf(a.slug)) - (order.indexOf(b.slug) === -1 ? 99 : order.indexOf(b.slug)));
};

const card = (book) => {
  const design = designs[book.slug];
  if (!design) return "";
  const live = Boolean(book.units && book.units.length);
  const tag = live ? "a" : "div";
  const attrs = live ? `href="/${book.slug}/"` : `aria-disabled="true"`;
  const label = live ? "Open" : "Not ready yet";
  const noun = book.genre === "poetry" ? (book.units.length === 1 ? "poem" : "poems") : book.genre === "play" ? "acts" : "chapters";
  const state = live ? `${book.units.length} ${noun}` : design.year;
  return `      <${tag} class="book ${live ? "live " : ""}${design.cls}" ${attrs}>
      <div class="cover">
        <div>
          <div class="t">${design.title}</div>
          <div class="a">${design.author}</div>
        </div>
        <div class="mark" aria-hidden="true"><svg viewBox="0 0 200 120" fill="none" stroke-width="1.3">${design.art}</svg></div>
        <div class="y">${design.year}</div>
      </div>
      <div class="label"><span>${label}</span><span class="state">${state}</span></div>
      </${tag}>`;
};

const shelf = SECTIONS.map(({ key, label }) => {
  const list = byGenre(key);
  if (!list.length) return "";
  return `  <section class="shelf-section">
    <div class="shelf-head"><p class="k">${label}</p><span></span></div>
    <div class="shelf">
${list.map(card).filter(Boolean).join("\n")}
    </div>
  </section>`;
})
  .filter(Boolean)
  .join("\n\n");

const palette = books
  .map((book) => {
    const d = designs[book.slug];
    if (!d) return "";
    return `  .${d.cls} { --a: ${d.a}; --b: ${d.b}; --on: ${d.on}; --edge: ${d.edge}; --motif: ${d.motif}; }`;
  })
  .filter(Boolean)
  .join("\n");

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
html = html.replace(/(  \.(frank|drac|jek|dor|screw|gats|ham|mac|leaf)\s*\{[^}]*\}\n?)+/, palette + "\n");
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
