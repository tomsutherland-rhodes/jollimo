import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const cssSources = [
  "lib/door.css", "theme.css", "rebuild-src/src/styles/global.css", "rebuild-src/src/styles/paper.css",
  "site-glow.css", "site-global-nav.css", "reader-boost-pilot.css", "atlas.css", "reader/reading.css",
  "continue-reading.css", "paper.css",
];
const inlineSources = [
  "lib/views.mjs", "lib/home-desk.mjs", "lib/console-desk.mjs", "lib/print-view.mjs", "lib/q2-exam-words-view.mjs",
  "welcome/index.html", "scripts/build-reading-boost-games.mjs", "reader-live.js", "notifications.js",
];

test("functional CSS and inline styles keep the documented 11px floor", () => {
  for (const file of [...cssSources, ...inlineSources]) {
    const source = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const match of source.matchAll(/font-size\s*:\s*([0-9.]+)px/g)) {
      assert.ok(Number(match[1]) >= 11, `${file}: font-size ${match[1]}px is below the 11px floor`);
    }
    for (const match of source.matchAll(/\bfont\s*:\s*([^;{}]+)/g)) {
      const size = match[1].match(/([0-9.]+)px/);
      if (size) assert.ok(Number(size[1]) >= 11, `${file}: font shorthand ${size[1]}px is below the 11px floor`);
    }
  }
});

test("the shared score badge has a light fallback and theme-aware caption", () => {
  const theme = read("theme.css");
  assert.match(theme, /\.score-inner\s*\{[^}]*background: var\(--paper-card, var\(--paper, #fff7e8\)\)/);
  assert.match(theme, /html\[data-theme="dark"\] \.reading-score\.read-today/);
  assert.match(theme, /html\[data-theme="dark"\] \.reading-score\.no-read-today/);
});

test("the gateway theme bootstrap Paper-locks non-Lamp surfaces", () => {
  for (const file of ["theme.js", "lib/gateway.mjs"]) {
    const source = read(file);
    for (const route of ["login", "join", "home", "console", "welcome", "games"]) assert.ok(source.includes(route), `${file}: ${route} must remain Paper-only`);
  }
});

test("hidden shelf cards cannot be resurrected by their display rule", () => {
  assert.match(read("rebuild-src/src/styles/paper.css"), /\.shelf-page \.book-card\[hidden\][\s\S]{0,140}display:\s*none\s*!important/);
  assert.match(read("rebuild-src/src/styles/paper.css"), /\.shelf-page \.shelf-section\[hidden\]/);
});

test("guests see no fake zero score and no writable annotation composer", () => {
  assert.match(read("lib/gateway.mjs"), /if \(!account\) return \{ ok: true, guest: true, rating: null \};/);
  const reader = read("rebuild-src/public/reader-app.js");
  assert.match(reader, /let annotationAllowed = false/);
  assert.match(reader, /form\.replaceWith\(gate\)/);
  assert.match(read("rebuild-src/src/pages/book/[slug]/[chapter].astro"), /id="local-note-form"[^>]*hidden>/);
});

test("reader prose keeps a readable measure and the annotation rail has one scrollbar", () => {
  const paper = read("rebuild-src/src/styles/paper.css");
  const global = read("rebuild-src/src/styles/global.css");
  assert.match(paper, /\.reading-body \{[^}]*max-width:\s*70ch/);
  assert.match(global, /\.margin-notes \{[^}]*position:\s*relative[^}]*overflow:\s*visible/);
  assert.match(global, /body:has\(\.margin-notes\) \.reading-score \{ display: none !important; \}/);
});
