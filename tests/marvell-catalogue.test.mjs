import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { WORK_DATES } from "../lib/catalogue-meta.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = JSON.parse(readFileSync(join(root, "docs", "marvell-catalogue-source.json"), "utf8"));
const marvell = CATALOGUE.filter((book) => book.author === "Andrew Marvell");
const bySlug = new Map(CATALOGUE.map((book) => [book.slug, book]));

test("the full Andrew Marvell catalogue is present and matches the source manifest", () => {
  assert.equal(source.author, "Andrew Marvell");
  assert.equal(marvell.length, source.works.length);
  assert.equal(marvell.length, 57);
  assert.equal(new Set(marvell.map((book) => book.slug)).size, 57);
  for (const work of source.works) {
    const found = bySlug.get(work.slug);
    assert.ok(found, `missing Marvell work: ${work.slug}`);
    assert.equal(found.title, work.title);
    assert.equal(found.author, "Andrew Marvell");
    assert.equal(found.genre, "poetry");
    assert.equal(found.units.length, 1, `${work.slug} should be a single poem unit`);
    assert.equal(found.units[0].words, work.words, `${work.slug} word count changed`);
  }
  assert.equal(source.works.filter((work) => work.kind === "new").length, 56);
  assert.ok(bySlug.has("to-his-coy-mistress"), "the existing To His Coy Mistress must remain");
});

test("every AllPoetry title is accounted for: mapped to a catalogue work or explicitly excluded as an excerpt/variant", () => {
  assert.equal(source.allpoetryChecklist.length, 62);
  for (const row of source.allpoetryChecklist) {
    assert.ok(["catalogue", "excluded"].includes(row.outcome), `unresolved AllPoetry row: ${row.allpoetry}`);
    if (row.outcome === "catalogue") assert.ok(bySlug.has(row.slug), `AllPoetry row points at missing work: ${row.slug}`);
  }
  const mapped = new Set(source.allpoetryChecklist.filter((row) => row.outcome === "catalogue").map((row) => row.slug));
  for (const work of source.works) assert.ok(mapped.has(work.slug), `Marvell work has no AllPoetry checklist row: ${work.title}`);
  assert.deepEqual(
    source.excludedAllPoetryEntries.map((entry) => entry.allpoetry).sort(),
    ["A Garden, Written after the Civil Wars", "Aliter", "Cromwell's Return", "Translator"],
  );
});

test("every added Marvell poem has a generated reader page, search entry, and dated provenance", () => {
  const search = JSON.parse(readFileSync(join(root, "search-index.json"), "utf8"));
  const searchHrefs = new Set(search.map((entry) => entry.href));
  for (const work of source.works.filter((entry) => entry.kind === "new")) {
    assert.ok(existsSync(join(root, "book", work.slug, "1", "index.html")), `missing reader page for ${work.slug}`);
    assert.ok(searchHrefs.has(`/book/${work.slug}/1/`), `missing search entry for ${work.slug}`);
    const date = WORK_DATES[work.slug];
    assert.ok(date, `missing work date for ${work.slug}`);
    assert.equal(date.year, work.year);
    assert.ok(["verified", "probable"].includes(date.confidence), `bad date confidence for ${work.slug}`);
    assert.ok(Array.isArray(date.sources) && date.sources.includes(work.sourceUrl), `missing source citation for ${work.slug}`);
  }
  const authorPage = readFileSync(join(root, "poets", "andrew-marvell", "index.html"), "utf8");
  assert.equal((authorPage.match(/data-kind="poem"/g) || []).length, 57);
  assert.match(authorPage, /57 poems/);
});
