import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { WORK_DATES } from "../lib/catalogue-meta.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = JSON.parse(readFileSync(join(root, "docs", "marvell-catalogue-source.json"), "utf8"));
const rawList = JSON.parse(readFileSync(join(root, "docs", "allpoetry-marvell-list.json"), "utf8"));
const search = JSON.parse(readFileSync(join(root, "search-index.json"), "utf8"));
const marvell = CATALOGUE.filter((book) => book.author === "Andrew Marvell");
const bySlug = new Map(CATALOGUE.map((book) => [book.slug, book]));
const workBySlug = new Map(source.works.map((work) => [work.slug, work]));
const squash = (value) => String(value || "").replace(/\s+/g, " ").trim();
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

const AITKEN_ONLY = [
  "poem-andrew-marvell-upon-the-death-of-the-lord-hastings",
  "poem-andrew-marvell-the-loyal-scot",
  "poem-andrew-marvell-in-eandem-reginae-sueciae-transmissam",
  "poem-andrew-marvell-ad-regem-carolum-parodia",
  "poem-andrew-marvell-to-king-charles-i-greek-epigram",
];

test("the source manifest is internally consistent and describes all 62 Marvell works", () => {
  assert.equal(source.author, "Andrew Marvell");
  assert.equal(source.works.length, 62);
  assert.equal(source.works.filter((work) => work.kind === "new").length, 61);
  assert.equal(source.works.filter((work) => work.kind === "existing").length, 1);
  assert.equal(marvell.length, 62);
  assert.equal(new Set(marvell.map((book) => book.slug)).size, 62);
  for (const work of source.works) {
    const found = bySlug.get(work.slug);
    assert.ok(found, `missing catalogue work ${work.slug}`);
    assert.equal(found.title, work.title);
    assert.equal(found.author, "Andrew Marvell");
    assert.equal(found.genre, "poetry");
    assert.equal(found.units.length, 1, `${work.slug} should be a single unit`);
    assert.equal(found.units[0].title, work.title);
    assert.equal(found.units[0].words, work.words, `${work.slug} word count changed`);
    assert.equal(sha256(work.text), work.sha256, `${work.slug} sha256 mismatch`);
    assert.equal(Buffer.byteLength(work.text), work.bytes, `${work.slug} byte count mismatch`);
    assert.equal((work.text.trim().match(/\S+/g) || []).length, work.words, `${work.slug} word count mismatch`);
    assert.equal(work.blocks.map((block) => block.lines.join("\n")).join("\n\n"), work.text, `${work.slug} text/block mismatch`);
    assert.equal(work.blocks.flatMap((block) => block.lines).length, work.lines, `${work.slug} line count mismatch`);
    assert.ok(!/allpoetry\.com/i.test(work.sourceUrl), `${work.slug} still uses an AllPoetry reading text`);
    assert.ok(Array.isArray(work.dateSources) && work.dateSources.includes(work.sourceUrl), `${work.slug} date sources omit its text source`);
    const date = WORK_DATES[work.slug];
    assert.ok(date, `missing WORK_DATES for ${work.slug}`);
    assert.equal(date.year, work.year);
    assert.equal(date.kind, "first-publication");
    assert.equal(date.confidence, work.dateConfidence);
    assert.deepEqual(date.sources, work.dateSources);
    assert.ok(["verified", "probable"].includes(date.confidence), `bad date confidence for ${work.slug}`);
    if (work.lines >= 20) {
      const singletons = work.blocks.filter((block) => block.lines.length === 1).length;
      assert.ok(singletons / work.blocks.length <= 0.5, `${work.slug} is still laid out as one-line stanzas`);
    }
  }
  assert.equal(bySlug.get("to-his-coy-mistress").units[0].words, 301);
  assert.equal(workBySlug.get("to-his-coy-mistress").lines, 46);
  assert.equal(workBySlug.get("to-his-coy-mistress").blocks.length, 1);
});

test("all 62 raw AllPoetry rows are preserved and every row is accounted for", () => {
  assert.equal(rawList.rows.length, 62);
  assert.deepEqual(source.allpoetryList.rows, rawList.rows);
  assert.equal(source.allpoetryChecklist.length, rawList.rows.length);
  for (const [i, row] of source.allpoetryChecklist.entries()) {
    assert.equal(row.allpoetry, rawList.rows[i].title, `checklist row ${i + 1} title changed`);
    assert.equal(row.href, rawList.rows[i].href, `checklist row ${i + 1} href changed`);
    assert.ok(["catalogue", "excluded"].includes(row.outcome), `unresolved row ${row.allpoetry}`);
    if (row.outcome === "catalogue") assert.ok(bySlug.has(row.slug), `row points at missing work: ${row.slug}`);
  }
  assert.equal(source.allpoetryChecklist[33].allpoetry, "On The Victory Obtained By Blake Over the Spaniards, In The");
  assert.equal(source.allpoetryChecklist[33].href, "/On-The-Victory-Obtained-By-Blake-Over-the-Spaniards,-In-The");
  assert.equal(source.allpoetryChecklist[33].slug, "poem-andrew-marvell-on-the-victory-obtained-by-blake");
  assert.equal(source.allpoetryChecklist[38].allpoetry, "The Death of Cromwell");
  assert.equal(source.allpoetryChecklist[38].slug, "poem-andrew-marvell-a-poem-upon-the-death-of-his-late-highness-the-lord-protector");
  const outcomes = source.allpoetryChecklist.reduce((acc, row) => { acc[row.outcome] = (acc[row.outcome] || 0) + 1; return acc; }, {});
  assert.deepEqual(outcomes, { catalogue: 58, excluded: 4 });
  assert.deepEqual(
    source.excludedAllPoetryEntries.map((entry) => entry.allpoetry).sort(),
    ["A Garden, Written after the Civil Wars", "Aliter", "Cromwell's Return", "Translator"],
  );
  const mapped = new Set(source.allpoetryChecklist.filter((row) => row.outcome === "catalogue").map((row) => row.slug));
  assert.equal(mapped.size, 57);
  const unmapped = source.works.filter((work) => !mapped.has(work.slug)).map((work) => work.slug).sort();
  assert.deepEqual(unmapped, [...AITKEN_ONLY].sort());
  assert.equal(marvell.filter((book) => mapped.has(book.slug)).length, 57);
});

test("first-publication dates and provenance are corrected and verifiable", () => {
  const corrected = {
    "poem-andrew-marvell-dignissimo-suo-amico-doctori-wittie": 1651,
    "poem-andrew-marvell-to-his-worthy-friend-doctor-witty-upon-his-translation-of-the-popular-errors": 1651,
    "poem-andrew-marvell-the-first-anniversary-of-the-government-under-his-highness-the-lord-protector": 1655,
    "poem-andrew-marvell-on-mr-miltons-paradise-lost": 1674,
    "poem-andrew-marvell-on-the-victory-obtained-by-blake": 1674,
  };
  for (const [slug, year] of Object.entries(corrected)) {
    const work = workBySlug.get(slug);
    assert.equal(work.year, year, `${slug} still has the wrong first-publication year`);
    assert.equal(work.dateConfidence, "verified");
    assert.equal(WORK_DATES[slug].year, year);
    assert.ok(work.dateSources.length >= 2, `${slug} should cite both the text source and the date evidence`);
  }
  assert.equal(workBySlug.get("poem-andrew-marvell-to-christina-queen-of-sweden").year, 1694);
  assert.match(workBySlug.get("poem-andrew-marvell-to-christina-queen-of-sweden").notes, /Fleetwood Shepheard/);
  assert.match(workBySlug.get("poem-andrew-marvell-to-christina-queen-of-sweden").notes, /Toland/);
  assert.match(workBySlug.get("poem-andrew-marvell-nostradamus-prophecy").notes, /doubtful/i);
  assert.match(workBySlug.get("poem-andrew-marvell-a-poem-upon-the-death-of-his-late-highness-the-lord-protector").notes, /incomplete/i);
  for (const slug of AITKEN_ONLY) {
    assert.ok(workBySlug.has(slug), `missing Aitken-only work ${slug}`);
  }
  assert.equal(workBySlug.get("poem-andrew-marvell-upon-the-death-of-the-lord-hastings").year, 1649);
  assert.equal(workBySlug.get("poem-andrew-marvell-the-loyal-scot").year, 1694);
  assert.equal(workBySlug.get("poem-andrew-marvell-in-eandem-reginae-sueciae-transmissam").year, 1681);
  assert.equal(workBySlug.get("poem-andrew-marvell-ad-regem-carolum-parodia").year, 1637);
  assert.equal(workBySlug.get("poem-andrew-marvell-to-king-charles-i-greek-epigram").year, 1637);
});

test("the replacement texts have the right edition structure and do not carry AllPoetry's defects", () => {
  const last = workBySlug.get("poem-andrew-marvell-last-instructions-to-a-painter");
  assert.equal(last.lines, 948);
  assert.equal(last.blocks.length, 47);
  assert.equal(last.blocks[0].lines[0], "After two sittings, now our Lady State,");
  assert.equal(last.blocks.at(-1).lines.at(-1), "Himself the Poet and the Painter too.");
  assert.match(last.text, /Not so brave Douglas/);
  assert.ok(!/So his bold Tube/i.test(last.text), "the separate poem To the King must not be appended");
  assert.ok(!/pérfect|malleáble|Hercúlean/.test(last.text), "AllPoetry scansion accents must not remain");
  assert.equal(last.blocks[0].lines.length, 28);

  const nostradamus = workBySlug.get("poem-andrew-marvell-nostradamus-prophecy");
  assert.equal(nostradamus.lines, 50);
  assert.equal(nostradamus.blocks.length, 2);
  assert.equal(nostradamus.blocks[1].lines.length, 2);
  assert.match(nostradamus.text, /The Frogs too late, grown weary of their pain,/);

  const lovelace = workBySlug.get("poem-andrew-marvell-to-his-noble-friend-mr-richard-lovelace-upon-his-poems");
  assert.equal(lovelace.lines, 51);
  assert.equal(lovelace.blocks.length, 3);
  assert.deepEqual(lovelace.blocks.map((block) => block.lines.length), [17, 16, 18]);
  assert.equal(lovelace.blocks[0].lines[0], "Sir,");
  assert.match(lovelace.text, /Because you write when going to the Warre;/);
  assert.ok(!/barbèd|congealèd/.test(lovelace.text));

  const christina = workBySlug.get("poem-andrew-marvell-to-christina-queen-of-sweden");
  assert.equal(christina.lines, 8);
  assert.equal(christina.blocks.length, 1);
  assert.equal(christina.sourceUrl, "https://quod.lib.umich.edu/e/eebo/A29976.0001.001");

  const protector = workBySlug.get("poem-andrew-marvell-a-poem-upon-the-death-of-his-late-highness-the-lord-protector");
  assert.equal(protector.lines, 324);
  assert.equal(protector.blocks.length, 29);
  assert.equal(protector.blocks.at(-1).lines.at(-1), "He threats no deluge, yet foretells a shower.");
  assert.match(protector.text, /The world with throes laboured beneath their load\./);
  assert.ok(!/fetch their blow\.\.\./.test(protector.text));
});

test("every added Marvell work has a generated reader page matching the manifest, a search entry and visible provenance", () => {
  assert.equal(search.length, CATALOGUE.reduce((total, book) => total + book.units.length, 0));
  const searchHrefs = new Set(search.map((entry) => entry.href));
  for (const work of source.works) {
    assert.ok(searchHrefs.has(`/book/${work.slug}/1/`), `missing search entry for ${work.slug}`);
    const pagePath = join(root, "book", work.slug, "1", "index.html");
    assert.ok(existsSync(pagePath), `missing reader page for ${work.slug}`);
    const unitDom = new JSDOM(readFileSync(pagePath, "utf8"));
    const unitDoc = unitDom.window.document;
    const expectedLines = work.blocks.flatMap((block) => block.lines).map(squash);
    const actualLines = Array.from(unitDoc.querySelectorAll(".reading-body span.line")).map((el) => squash(el.textContent));
    assert.deepEqual(actualLines, expectedLines, `reader page text differs for ${work.slug}`);
    assert.equal(unitDoc.querySelectorAll(".reading-body p.stanza").length, work.blocks.length, `stanza count differs for ${work.slug}`);
    const meta = squash(unitDoc.querySelector(".reader-meta")?.textContent);
    assert.match(meta, new RegExp(`^${work.words} words`));
    assert.match(meta, new RegExp(`${work.lines} lines`));
    const provenance = unitDoc.querySelector("[data-text-provenance]");
    assert.ok(provenance, `missing reader provenance block on ${work.slug}`);
    assert.ok(squash(provenance.textContent).includes(squash(work.edition)), `edition not surfaced on ${work.slug}`);
    assert.equal(provenance.querySelector("a")?.getAttribute("href"), work.sourceUrl, `source URL not surfaced on ${work.slug}`);
    if (work.notes) assert.ok(squash(provenance.textContent).includes(squash(work.notes)), `note not surfaced on ${work.slug}`);
    const landingPath = join(root, "book", work.slug, "index.html");
    assert.ok(existsSync(landingPath), `missing landing page for ${work.slug}`);
    const landingDoc = new JSDOM(readFileSync(landingPath, "utf8")).window.document;
    assert.ok(landingDoc.querySelector("[data-text-provenance]"), `missing landing provenance block for ${work.slug}`);
    if (work.notes) assert.ok(squash(landingDoc.querySelector("[data-text-provenance]").textContent).includes(squash(work.notes)), `landing note not surfaced on ${work.slug}`);
  }
  const authorPage = readFileSync(join(root, "poets", "andrew-marvell", "index.html"), "utf8");
  assert.equal((authorPage.match(/data-kind="poem"/g) || []).length, 62);
  assert.match(authorPage, /62 poems/);
});
