import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { CATALOGUE } from "../lib/catalogue.mjs";

const ROOT = "C:/Users/south/Documents/40 Tooling/4 Websites/Jollimo/coming-soon";
const slugify = (value) => String(value || "").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase();

test("every catalogue book and reading unit has a generated page", () => {
  const missing = [];
  for (const book of CATALOGUE) {
    if (!existsSync(`${ROOT}/book/${book.slug}/index.html`)) missing.push(`/book/${book.slug}/`);
    for (const unit of book.units || []) {
      if (!existsSync(`${ROOT}/book/${book.slug}/${unit.index}/index.html`)) missing.push(`/book/${book.slug}/${unit.index}/`);
    }
  }
  assert.deepEqual(missing.slice(0, 20), []);
});

test("every author has the correct writer or poet page", () => {
  const required = new Set();
  for (const book of CATALOGUE) {
    const kind = String(book.genre || "").toLowerCase() === "poetry" ? "poets" : "writers";
    required.add(`${kind}/${slugify(book.author)}`);
  }
  const missing = [...required].filter((path) => !existsSync(`${ROOT}/${path}/index.html`));
  assert.deepEqual(missing.slice(0, 20), []);
});

test("the served reader app is the same one the page builder uses", () => {
  assert.equal(
    readFileSync(`${ROOT}/reader-app.js`, "utf8"),
    readFileSync(`${ROOT}/rebuild-src/public/reader-app.js`, "utf8"),
  );
});
