import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readerContent, printView, printBookView } from "../lib/print-view.mjs";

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
  assert.match(html, /class="print-provisions"/);
  assert.ok(!html.includes('class="print-source"'));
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

test("print edition keeps every word of a poetry line", () => {
  const content = readerContent(page("book/poem-william-carlos-williams-the-red-wheelbarrow/1/index.html"));
  assert.equal(content.poetry, true);
  assert.deepEqual(content.stanzas[0], ["so much depends", "upon"]);
  assert.deepEqual(content.stanzas[1], ["a red wheel", "barrow"]);
  const html = printView({ book: { title: "The Red Wheelbarrow", author: "William Carlos Williams" }, unit: { index: 1, title: content.title }, content, href: "/book/poem-william-carlos-williams-the-red-wheelbarrow/1/" });
  assert.match(html, />so much depends</);
  assert.match(html, />a red wheel</);
  assert.match(html, />glazed with rain</);
  assert.match(html, />beside the white</);
});

test("whole-book print edition uses the book cover and page-breaks every part", () => {
  const first = readerContent(page("book/mhudi/1/index.html"));
  const second = readerContent(page("book/mhudi/2/index.html"));
  const html = printBookView({
    book: { title: "Mhudi", author: "Solomon T. Plaatje", slug: "mhudi" },
    entries: [
      { unit: { index: 1, title: first.title }, content: first, href: "/book/mhudi/1/" },
      { unit: { index: 2, title: second.title }, content: second, href: "/book/mhudi/2/" },
    ],
    href: "/book/mhudi/",
  });
  assert.match(html, /<h1>Mhudi<\/h1>/);
  assert.match(html, /print-book-unit/);
  assert.match(html, /Print \/ Save as PDF/);
  assert.equal((html.match(/<section class="print-body/g) || []).length, 2);
});
