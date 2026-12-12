import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

// PAGE WEIGHT — what a reading page may cost, and what it must still hold.
//
// Targets (revised 12 December 2026):
//   - every reading page is at most 400 KB brotli and at most 1.5 MB raw;
//   - a windowed page ships no permanent word spans: its words are spanned in the browser only near the viewport;
//   - the whole text is in the HTML, so every page can be read with JavaScript off.
//
// A unit of more than WINDOW_WORDS words is built as plain text carrying its first word index and word count, and
// reader-app.js ("WordRegistry") spans its words near the viewport. Short units ship fully spanned, as they always
// have. Every note, gloss and selection is anchored to a word index, so this file also checks that the numbering is
// unchanged, word for word, against the pages the site already had.
const WINDOW_WORDS = 3000;
const SPAN_LIMIT = 5000;
const BROTLI_LIMIT = 400 * 1024;
const RAW_LIMIT = 1.5 * 1024 * 1024;
const BROTLI_PARAM_QUALITY = constants.BROTLI_PARAM_QUALITY;
const SAMPLE = 120;
const root = process.cwd();

// These checks read built pages, so they need a build (in rebuild-src: pnpm build). Without one they are skipped and
// say so, rather than pass on nothing or fail on pages that have not been regenerated. The pages installed at the
// site root are the reference the rebuilt pages are compared with: the pages the site already had.
const built = path.join(root, "rebuild-src", "dist", "book");
const installed = path.join(root, "book");
const hasBuild = fs.existsSync(built);
const NO_BUILD = "skipped: nothing is built in rebuild-src/dist (build first, in rebuild-src: pnpm build)";
const mode = "rebuild-src/dist";

const decode = (text) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
// git checks text out with the machine's line endings, so they are not a difference between pages.
const sameLineEndings = (text) => text.replace(/\r\n/g, "\n");
const readingBody = (html) => {
  const start = html.indexOf('class="reading-body"');
  return start < 0 ? null : html.slice(start, html.indexOf("</article>", start));
};
const tokensOf = (text) => decode(text.replace(/<[^>]+>/g, "")).split(/\s+/).filter(Boolean);

// What a reader page holds. `words` are read from the unit attributes the windowed build adds; where a page has none
// (the pages installed before it), from the span every word used to be wrapped in.
function describe(html) {
  const body = readingBody(html);
  if (body === null) return null;
  const opener = /<(p|span)\b[^>]*\bdata-w-start="(\d+)" data-w-count="(\d+)"[^>]*>/g;
  const units = [];
  for (const open of body.matchAll(opener)) {
    const closer = new RegExp("<(/?)" + open[1] + "\\b[^>]*>", "g");
    closer.lastIndex = open.index + open[0].length;
    let depth = 1;
    let end = -1;
    let close;
    while ((close = closer.exec(body)) && depth > 0) {
      depth += close[1] ? -1 : 1;
      if (depth === 0) { end = close.index; break; }
    }
    const inner = end < 0 ? "" : body.slice(open.index + open[0].length, end);
    units.push({ start: Number(open[2]), count: Number(open[3]), words: tokensOf(inner), spans: (inner.match(/<span class="word/g) || []).length });
  }
  const spans = [...body.matchAll(/<span class="(word(?: noted)?)" data-i="(\d+)">([^<]*)<\/span>/g)];
  return {
    units,
    permanentSpans: spans.length,
    // Spans that are not words the page itself marks as noted at build time. A windowed page may keep those, so that
    // a noted word is marked before any script runs; it may keep nothing else.
    unmarkedSpans: spans.filter((span) => span[1] === "word").length,
    // [index, text] for every word, whether it arrives as a span or as plain text addressed by its unit's start index.
    words: units.length ? units.flatMap((unit) => unit.words.map((text, k) => [unit.start + k, text])) : spans.map((span) => [Number(span[2]), decode(span[3])]),
    declared: (html.match(/data-word-mode="([a-z]+)"/) || [])[1] || null,
  };
}

// Every reader page is listed, whatever its size: the long pages are few and large, and the many small ones are what
// the byte and the short-page checks are about. Each is read and described once, when first asked for.
const pages = [];
if (hasBuild) {
  for (const book of fs.readdirSync(built)) {
    const folder = path.join(built, book);
    if (!fs.statSync(folder).isDirectory()) continue;
    for (const unit of fs.readdirSync(folder)) {
      const file = path.join(folder, unit, "index.html");
      if (/^\d+$/.test(unit) && fs.existsSync(file)) pages.push({ book, unit, file, name: `${book}/${unit}` });
    }
  }
  pages.sort((a, b) => a.name.localeCompare(b.name));
}
const read = (page) => page.html ?? (page.html = sameLineEndings(fs.readFileSync(page.file, "utf8")));
const describePage = (page) => page.described ?? (page.described = describe(read(page)));
// The page the site already had, where one is installed. It can be behind the templates, so only its reading body
// (the part this change touches) is ever compared with a rebuilt page.
const committedHtml = (page) => {
  const file = path.join(installed, page.book, page.unit, "index.html");
  return fs.existsSync(file) ? sameLineEndings(fs.readFileSync(file, "utf8")) : null;
};
const windowedPages = pages.filter((page) => read(page).includes('data-word-mode="window"'));
const staticPages = pages.filter((page) => read(page).includes('data-word-mode="static"'));
const byWords = (list) => [...list].sort((a, b) => describePage(b).words.length - describePage(a).words.length);
// An even walk through a list at a fixed offset, so every part of the catalogue is represented and the choice never
// changes from one run to the next.
const sample = (list, count) => {
  if (list.length <= count) return list;
  return Array.from({ length: count }, (_, k) => list[(17 + Math.floor((k * list.length) / count)) % list.length]);
};
// The first word whose index or text differs, or null if there is none.
const firstWordsDiffer = (rebuilt, committed) => {
  const at = rebuilt.findIndex((word, k) => !committed[k] || committed[k][0] !== word[0] || committed[k][1] !== word[1]);
  return at < 0 ? null : { word: at, rebuilt: rebuilt[at], committed: committed[at] || null };
};
// Units run on from one another with no gap and no overlap, and each holds the number of words it says it does.
const unitsAreWhole = (described) => described.units.every((unit, k, units) => unit.words.length === unit.count && unit.start === (k ? units[k - 1].start + units[k - 1].count : 0));
const shortPageIsUnchanged = (rebuilt, committed) => rebuilt.words.length === committed.words.length && firstWordsDiffer(rebuilt.words, committed.words) === null;

test(`page weight: no page ships more than ${SPAN_LIMIT} permanent word spans (${mode})`, () => {
  if (!hasBuild) return test.skip(NO_BUILD);
  if (!pages.length) return test.skip("no reader page is built here: nothing to check");
  const offenders = pages.filter((page) => describePage(page).unmarkedSpans >= SPAN_LIMIT);
  assert.deepEqual(offenders.map((page) => `${page.name}: ${describePage(page).unmarkedSpans} spans`), []);
});

test("page weight: a windowed page ships no permanent word spans (the longest page, the second longest, and every other)", () => {
  if (!hasBuild) return test.skip(NO_BUILD);
  if (!windowedPages.length) return test.skip("no windowed page is built here: nothing to check");
  const offenders = windowedPages.filter((page) => describePage(page).unmarkedSpans > 0);
  assert.deepEqual(offenders.map((page) => `${page.name}: ${describePage(page).unmarkedSpans} spans`), []);
});

test("page weight: the whole text of every windowed page is in its HTML, word for word as the page the site already had", () => {
  // That is what a reader with JavaScript off, a search engine or an archive gets.
  const checked = windowedPages.filter((page) => committedHtml(page) !== null);
  if (!checked.length) return test.skip("no windowed page is built here, or none has an installed page to compare with");
  const wrong = [];
  for (const page of checked) {
    const rebuilt = describePage(page);
    const committed = describe(committedHtml(page));
    if (!committed) wrong.push(`${page.name}: no reading body in the installed page`);
    else if (!shortPageIsUnchanged(rebuilt, committed)) wrong.push(`${page.name}: ${rebuilt.words.length} words against ${committed.words.length}; first difference ${JSON.stringify(firstWordsDiffer(rebuilt.words, committed.words))}`);
  }
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} of ${checked.length} windowed pages differ from the page the site already had`);
});

test("page weight: the second longest page is windowed, keeps every word's index and ships whole (the longest page too)", () => {
  // The longest page is the one the browser test reads end to end. The second longest is checked in its own right
  // here, so a second long work is never left to "it works on one".
  const longest = byWords(windowedPages);
  if (longest.length < 2) return test.skip("no second windowed page is built here: nothing to check");
  for (const [place, page] of [["longest", longest[0]], ["second longest", longest[1]]]) {
    const rebuilt = describePage(page);
    assert.equal(rebuilt.declared, "window", `the ${place} page (${page.name}) is not declared windowed`);
    assert.equal(rebuilt.unmarkedSpans, 0, `the ${place} page ships ${rebuilt.unmarkedSpans} permanent word spans`);
    assert.ok(rebuilt.words.length > WINDOW_WORDS, `the ${place} page has ${rebuilt.words.length} words`);
    assert.ok(unitsAreWhole(rebuilt), `the ${place} page: a unit does not follow the last, or does not hold the words it says`);
    assert.ok(rebuilt.units.every((unit) => unit.spans === 0), `the ${place} page: a unit ships spans`);
    const committed = committedHtml(page);
    if (committed) {
      const before = describe(committed);
      assert.ok(before && shortPageIsUnchanged(rebuilt, before), `the ${place} page: a word's index or text moved (${rebuilt.words.length} words against ${before && before.words.length}; ${JSON.stringify(firstWordsDiffer(rebuilt.words, before.words))})`);
    }
  }
});

test(`page weight: no page is over 400 KB brotli or 1.5 MB raw (${mode})`, () => {
  if (!hasBuild) return test.skip(NO_BUILD);
  if (!pages.length) return test.skip("no reader page is built here: nothing to check");
  const tooBig = [];
  let largest = { name: null, bytes: 0 };
  for (const page of pages) {
    const html = read(page);
    const bytes = Buffer.byteLength(html);
    if (bytes > largest.bytes) largest = { name: page.name, bytes };
    // A page under 250 KB raw is under 400 KB however it is compressed, so only the larger ones are compressed.
    // Quality 5 is what a content network uses by default, and it compresses less than brotli's best quality
    // (385 KB against 338 KB for the longest page), so the page is judged by the larger figure.
    if (bytes <= RAW_LIMIT && bytes < 250 * 1024) continue;
    const brotli = brotliCompressSync(Buffer.from(html), { params: { [BROTLI_PARAM_QUALITY]: 5 } }).length;
    if (bytes > RAW_LIMIT || brotli > BROTLI_LIMIT) tooBig.push(`${page.name}: ${(bytes / 1024 / 1024).toFixed(2)} MB raw, ${(brotli / 1024).toFixed(1)} KB brotli`);
  }
  assert.deepEqual(tooBig, [], `largest page ${largest.name}: ${(largest.bytes / 1024).toFixed(1)} KB raw`);
});

test(`page weight: a short page is unchanged: the largest (just under the threshold), the smallest, the middle and a sample of ${SAMPLE}`, () => {
  if (!hasBuild) return test.skip(NO_BUILD);
  if (!staticPages.length) return test.skip("no short page is built here: nothing to check");
  const ordered = byWords(staticPages);
  const chosen = [...new Set([ordered[0], ordered[Math.floor(ordered.length / 2)], ordered.at(-1), ...sample(staticPages, SAMPLE)])];
  // Only the attributes this change adds are taken out before the two reading bodies are compared.
  const strip = (html) => readingBody(html).replace(/ data-word-mode="static"/, "").replace(/ data-w-start="\d+" data-w-count="\d+"/g, "");
  const wrong = [];
  for (const page of chosen) {
    const rebuilt = describePage(page);
    if (rebuilt.declared !== "static" || rebuilt.words.length > WINDOW_WORDS) { wrong.push(`${page.name}: ${rebuilt.words.length} words declared "${rebuilt.declared}"`); continue; }
    // As before the change: every word a span, and nothing else.
    if (!unitsAreWhole(rebuilt) || rebuilt.permanentSpans !== rebuilt.words.length) { wrong.push(`${page.name}: a word without a span, or a unit that does not hold the words it says`); continue; }
    const committed = committedHtml(page);
    if (committed === null) continue; // nothing installed to compare with
    const before = describe(committed);
    if (!before) { wrong.push(`${page.name}: no reading body in the installed page`); continue; }
    if (!shortPageIsUnchanged(rebuilt, before)) wrong.push(`${page.name}: ${rebuilt.words.length} words against ${before.words.length}; first difference ${JSON.stringify(firstWordsDiffer(rebuilt.words, before.words))}`);
    else if (strip(read(page)) !== strip(committed)) wrong.push(`${page.name}: the reading body differs beyond the word-addressing attributes`);
  }
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} of ${chosen.length} short pages differ (largest: ${ordered[0].name}, ${describePage(ordered[0]).words.length} words)`);
});

test(`page weight: every long unit is built as plain text, every short one fully spanned, and the numbering is whole (${mode})`, () => {
  if (!hasBuild) return test.skip(NO_BUILD);
  if (!pages.length) return test.skip("no reader page is built here: nothing to check");
  const wrong = [];
  for (const page of windowedPages) {
    const described = describePage(page);
    if (described.declared !== "window" || described.words.length <= WINDOW_WORDS) wrong.push(`${page.name}: ${described.words.length} words declared "${described.declared}"`);
    else if (!unitsAreWhole(described)) wrong.push(`${page.name}: a unit does not follow the last, or does not hold the words it says`);
  }
  for (const page of staticPages) {
    const described = describePage(page);
    if (described.declared !== "static" || described.words.length > WINDOW_WORDS) wrong.push(`${page.name}: ${described.words.length} words declared "${described.declared}"`);
    else if (!unitsAreWhole(described) || described.permanentSpans !== described.words.length) wrong.push(`${page.name}: a unit does not hold a span for each of its words`);
  }
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} pages are built wrongly`);
});

test("page weight: a windowed page loads a reader script that knows how to span its words", () => {
  if (!hasBuild) return test.skip(NO_BUILD);
  if (!windowedPages.length) return test.skip("no windowed page is built here: nothing to check");
  const scriptAt = path.join(root, "rebuild-src", "dist", "reader-app.js");
  const script = fs.existsSync(scriptAt) ? fs.readFileSync(scriptAt, "utf8") : "";
  assert.match(script, /reading-body\[data-word-mode\]/, `${path.basename(scriptAt)} cannot span a windowed page such as ${windowedPages[0].name}`);
});
