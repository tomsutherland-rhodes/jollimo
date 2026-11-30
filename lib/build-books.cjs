// BUILD READING PAGES FOR EVERY INGESTED BOOK.
//
// Same skin as Frankenstein, same tap-to-note behaviour, no glosses (those were curated by hand for one text). Each
// paragraph is separated by a blank line in the source, so the paragraphing is the text's, not an inference.

const { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync } = require("node:fs");
const { join } = require("node:path");
const { createHash } = require("node:crypto");

const ROOT = "C:/Users/south/Documents/40 Tooling/4 Websites/Passage Reading";
const BOOKS = join(ROOT, "books");
const OUT = join(ROOT, "booksite");
const BASE = "/"; // each book is served at its own root path, set per book below
const FRANKEN_CSS = join(ROOT, "site4", "reading.css");

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const css = readFileSync(FRANKEN_CSS, "utf8")
  .replace(/url\("data:image\/svg\+xml/g, 'url("data:image/svg+xml')
  .replace(/\/frankenstein\//g, "/");

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const manifest = [];

for (const slug of readdirSync(BOOKS)) {
  const unitFile = join(BOOKS, slug, "units.json");
  if (!existsSync(unitFile)) continue;
  const book = JSON.parse(readFileSync(unitFile, "utf8"));
  const dir = join(OUT, slug);
  mkdirSync(dir, { recursive: true });
  copyFileSync(join(ROOT, "site4", "notes.js"), join(dir, "notes.js"));
  copyFileSync(join(ROOT, "sync.js"), join(dir, "sync.js"));
  writeFileSync(join(dir, "reading.css"), css.split("/frankenstein/").join(`/${slug}/`), "utf8");

  const toc = book.units
    .map((unit, i) => `      <li><a href="/${slug}/chapter-${String(i + 1).padStart(2, "0")}.html"><span>${esc(unit.title)}</span><span class="w3">${unit.words.toLocaleString("en-GB")} words</span></a></li>`)
    .join("\n");

  writeFileSync(
    join(dir, "index.html"),
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(book.title)} — ${esc(book.author)}</title>
<meta name="description" content="${esc(book.title)} by ${esc(book.author)}, ${book.year}. A public-domain reading surface.">
<link rel="stylesheet" href="/${slug}/reading.css"></head><body>
<div class="frame">
  <header class="top"><a href="/" style="color:inherit">jollimo.</a><span>Public domain</span></header>
  <section class="unit" data-voice="confession" style="grid-column:1/-1">
    <p class="kicker">${esc(book.author)} &middot; ${book.year}</p>
    <h1>${esc(book.title)}</h1>
    <p class="dateline">${book.units.length} chapters &middot; ${book.words.toLocaleString("en-GB")} words</p>
    <ol class="toc">
${toc}
    </ol>
  </section>
  <footer class="meta">
    <p><strong>Edition.</strong> ${esc(book.source)}.</p>
    <p><strong>Canonical sha256</strong> <code>${book.canonical}</code> &middot; ${book.bytes.toLocaleString("en-GB")} canonical bytes.</p>
    <p>Public domain. The text is the source's, not retyped here.</p>
  </footer>
</div>
</body></html>
`,
    "utf8",
  );

  for (const [i, unit] of book.units.entries()) {
      const isPoetry = (book.genre || "prose") === "poetry";
      const paragraphs = unit.text.split(/\n\n+/).filter(Boolean);
      let cursor = 0;
      const body = paragraphs
        .map((paragraph, pIndex) => {
          if (!isPoetry) {
            const tokens = paragraph.split(/\s+/).filter(Boolean);
            const words = tokens
              .map((token, offset) => `<span class="w" data-i="${cursor + offset}">${esc(token)}</span>`)
              .join(" ");
            cursor += tokens.length;
            return `      <p${pIndex === 0 ? ' class="opening"' : ""} data-p="${pIndex}">${words}</p>`;
          }
          // a poem: each source line is a line, and every word stays individually tappable
          const rendered = paragraph
            .split(/\n/)
            .filter((line) => line.trim())
            .map((line) => {
              const tokens = line.split(/\s+/).filter(Boolean);
              const words = tokens
                .map((token, offset) => `<span class="w" data-i="${cursor + offset}">${esc(token)}</span>`)
                .join(" ");
              cursor += tokens.length;
              return words;
            });
          return `      <p class="stanza" data-p="${pIndex}">${rendered.join("<br>")}</p>`;
        })
        .join("\n");

    const prev = i > 0 ? `<a href="/${slug}/chapter-${String(i).padStart(2, "0")}.html">&larr; ${esc(book.units[i - 1].title)}</a>` : `<a href="/${slug}/index.html">&larr; Contents</a>`;
    const next = i < book.units.length - 1 ? `<a href="/${slug}/chapter-${String(i + 2).padStart(2, "0")}.html">${esc(book.units[i + 1].title)} &rarr;</a>` : `<a href="/${slug}/index.html">Contents &rarr;</a>`;

    writeFileSync(
      join(dir, `chapter-${String(i + 1).padStart(2, "0")}.html`),
      `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(unit.title)} — ${esc(book.title)}</title>
<link rel="stylesheet" href="/${slug}/reading.css"></head><body>
<div class="frame">
  <header class="top"><a href="/${slug}/index.html" style="color:inherit">${esc(book.title)}</a><span><a href="/${slug}/index.html">contents</a></span></header>
  <section class="unit" data-voice="confession">
    <p class="kicker">${esc(book.author)} &middot; ${book.year}</p>
    <h1>${esc(unit.title)}</h1>
    <p class="dateline">${unit.words.toLocaleString("en-GB")} words &middot; ${isPoetry ? paragraphs.reduce((n, para) => n + para.split(/\n/).filter((l) => l.trim()).length, 0) + " lines" : paragraphs.length + " paragraphs"}</p>
    <div class="text" data-unit="${esc(unit.title)}" data-book="${slug}" data-genre="${esc(book.genre || "prose")}" data-chapter="${i + 1}" data-slug="chapter-${String(i + 1).padStart(2, "0")}.html">
${body}
    </div>
  </section>
  <aside class="margin">
    <section class="margins" data-notes>
      <h2>Your notes</h2>
      <p class="empty" data-empty>${(book.genre === "poetry" ? "Tap a line" : book.genre === "play" ? "Tap a speech" : "Tap a sentence")} in the text. Then write what you notice. Your notes stay on this device.</p>
      <ul data-list></ul>
      <div class="row">
        <button class="act" data-export>Export notes</button>
        <button class="act" data-import-button>Import notes</button>
        <input type="file" accept="application/json" data-import hidden>
      </div>
    </section>
  </aside>
  <nav class="pager"><span>${prev}</span><span>${next}</span></nav>
  <footer class="meta"><p><strong>Source.</strong> ${esc(book.source)} &middot; text fingerprint (sha256) <code>${book.canonical}</code></p></footer>
</div>
<script src="/${slug}/notes.js"></script>
<script src="/${slug}/sync.js"></script>
</body></html>
`,
      "utf8",
    );
  }

  manifest.push({ slug, title: book.title, author: book.author, year: book.year, chapters: book.units.length, words: book.words, canonical: book.canonical });
  console.log(`${slug}: ${book.units.length} chapters rendered`);
}

writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
console.log(`manifest: ${manifest.length} book(s)`);
