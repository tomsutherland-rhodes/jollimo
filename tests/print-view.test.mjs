import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readerContent, printView } from "../lib/print-view.mjs";

const page = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("print edition extracts a prose chapter and keeps its paragraphs", () => {
  const content = readerContent(page("book/mhudi/1/index.html"));
  assert.equal(content.title, "A Tragedy and its Vendetta");
  assert.equal(content.poetry, false);
  assert.ok(content.paragraphs.length > 20);
  const html = printView({ book: { title: "Mhudi", author: "Solomon T. Plaatje" }, unit: { index: 1, title: content.title }, content, href: "/book/mhudi/1/" });
  assert.match(html, /Mission/);
  assert.match(html, /Vision/);
  assert.match(html, /not-for-profit reading project/);
  assert.match(html, /Print \/ Save as PDF/);
  assert.match(html, /A4/);
  assert.match(html, /Solomon T\. Plaatje/);
});

test("print edition preserves poetry as stanzas and lines", () => {
  const content = readerContent(page("book/collected-poems-roy-campbell/112/index.html"));
  assert.equal(content.title, "The Georgiad");
  assert.equal(content.poetry, true);
  assert.ok(content.stanzas.length > 10);
  assert.ok(content.stanzas.some((stanza) => stanza.length > 1));
  const html = printView({ book: { title: "The Collected Poems of Roy Campbell, Volume 1", author: "Roy Campbell" }, unit: { index: 112, title: content.title }, content, href: "/book/collected-poems-roy-campbell/112/" });
  assert.match(html, /class="print-stanza"/);
  assert.match(html, /class="print-line"/);
  assert.match(html, /Roy Campbell/);
  assert.match(html, /Please keep this notice/);
});
