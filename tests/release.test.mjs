import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { READER_CLIENT_ASSETS } from "../scripts/reader-client-assets.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const slugify = (value) => String(value || "").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase();

test("every catalogue book and reading unit has a generated page", () => {
  const missing = [];
  for (const book of CATALOGUE) {
    if (!existsSync(join(ROOT, "book", book.slug, "index.html"))) missing.push(`/book/${book.slug}/`);
    for (const unit of book.units || []) {
      if (!existsSync(join(ROOT, "book", book.slug, String(unit.index), "index.html"))) missing.push(`/book/${book.slug}/${unit.index}/`);
    }
  }
  assert.deepEqual(missing.slice(0, 20), []);
});

test("the committed book tree contains exactly the catalogue pages", () => {
  const expected = new Set();
  for (const book of CATALOGUE) {
    expected.add(join("book", book.slug, "index.html"));
    for (const unit of book.units || []) expected.add(join("book", book.slug, String(unit.index), "index.html"));
  }
  const actual = new Set();
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name === "index.html") actual.add(relative(ROOT, path));
    }
  };
  walk(join(ROOT, "book"));
  const missing = [...expected].filter((path) => !actual.has(path));
  const extra = [...actual].filter((path) => !expected.has(path));
  assert.deepEqual({ missing: missing.slice(0, 20), extra: extra.slice(0, 20) }, { missing: [], extra: [] });
});

test("every author has the correct writer or poet page", () => {
  const required = new Set();
  for (const book of CATALOGUE) {
    const kind = String(book.genre || "").toLowerCase() === "poetry" ? "poets" : "writers";
    required.add(`${kind}/${slugify(book.author)}`);
  }
  const missing = [...required].filter((path) => !existsSync(join(ROOT, path, "index.html")));
  assert.deepEqual(missing.slice(0, 20), []);
});

test("every served reader client file matches its rebuild source", () => {
  assert.ok(READER_CLIENT_ASSETS.length > 0, "the shared reader client asset list is empty");
  const mismatched = READER_CLIENT_ASSETS.filter((name) => {
    const source = join(ROOT, "rebuild-src", "public", name);
    const served = join(ROOT, name);
    if (!existsSync(source) || !existsSync(served)) return true;
    return readFileSync(served, "utf8") !== readFileSync(source, "utf8");
  });
  assert.deepEqual(mismatched, []);
});

test("the reading-set notice is a top alert, not a blocking modal", () => {
  const script = readFileSync(join(ROOT, "rebuild-src", "public", "homework-broadcast.js"), "utf8");
  assert.doesNotMatch(script, /homework-broadcast-card|aria-modal="true"|homework-broadcast-open/);
  assert.match(script, /alert\.className = "reading-alert"/);
  assert.match(script, /document\.body\.prepend\(alert\)/);
});

test("the site-wide reveal can reveal very tall reading surfaces", () => {
  const source = readFileSync(join(ROOT, "rebuild-src", "public", "site-glow.js"), "utf8");
  assert.equal(readFileSync(join(ROOT, "site-glow.js"), "utf8"), source);
  assert.match(source, /rootMargin: "0px 0px -5% 0px", threshold: 0 \}/);
});

test("the glowing reader follows the dark theme instead of leaving light text on lit paper", () => {
  const source = readFileSync(join(ROOT, "rebuild-src", "public", "site-glow.css"), "utf8");
  assert.equal(readFileSync(join(ROOT, "site-glow.css"), "utf8"), source);
  assert.match(source, /html\[data-theme="dark"\]\[data-glow-page="reader"\] \.reader-main/);
  assert.match(source, /background: linear-gradient\(168deg, #2b241a, #1d1812\)/);
});

test("every public HTML shell carries the AGPL source notice", () => {
  const shells = [
    "rebuild-src/src/layouts/Base.astro",
    "lib/gateway.mjs",
    "welcome/index.html",
    "search/index.html",
    "games/index.html",
    "404.html",
  ];
  for (const file of shells) {
    assert.match(readFileSync(join(ROOT, file), "utf8"), /Source code<\/a> is free under AGPL-3\.0-or-later\./, `${file} has no source/licence notice`);
  }
  assert.match(readFileSync(join(ROOT, "site-global-nav.js"), "utf8"), /Source · AGPL-3\.0-or-later/, "Atlas has no source/licence link");
});

test("every legacy notes.js copy matches lib/notes.js", () => {
  const expected = readFileSync(join(ROOT, "lib", "notes.js"), "utf8");
  const copies = readdirSync(ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ label: `${entry.name}/notes.js`, file: join(ROOT, entry.name, "notes.js") }))
    .filter((entry) => existsSync(entry.file));
  assert.ok(copies.length > 0, "no legacy notes.js copies were found");
  const mismatched = copies.filter((entry) => readFileSync(entry.file, "utf8") !== expected).map((entry) => entry.label);
  assert.deepEqual(mismatched.slice(0, 20), []);
});
