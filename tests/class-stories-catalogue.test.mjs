import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../lib/catalogue.mjs";
import { AUTHOR_META, WORK_DATES } from "../lib/catalogue-meta.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const source = JSON.parse(readFileSync(join(ROOT, "docs", "class-stories-source.json"), "utf8"));
const bySlug = new Map(source.works.map((work) => [work.slug, work]));
const CJK = /[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/u;
const slugify = (value) => String(value || "").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase();

test("the three class stories are public prose books with one reading unit each", () => {
  assert.deepEqual(source.works.map((work) => work.slug), ["the-story-of-an-hour", "the-open-window", "a-haunted-house"]);
  for (const work of source.works) {
    const entry = CATALOGUE.find((book) => book.slug === work.slug);
    assert.ok(entry, `${work.slug} is missing from the catalogue`);
    assert.deepEqual(entry, {
      slug: work.slug,
      title: work.title,
      author: work.author,
      genre: "prose",
      units: [{ index: 1, title: work.title, words: work.words }],
    });
  }
});

test("the class-story canonical texts are the story text only, with matching hashes and word counts", () => {
  for (const work of source.works) {
    assert.equal(createHash("sha256").update(work.text, "utf8").digest("hex"), work.sha256, `${work.slug}: canonical hash`);
    assert.equal((work.text.trim().match(/\S+/g) || []).length, work.words, `${work.slug}: word count`);
    assert.equal(Buffer.byteLength(work.text, "utf8"), work.bytes, `${work.slug}: byte count`);
    assert.equal(work.blocks.map((block) => block.lines.join("\n")).join("\n\n"), work.text, `${work.slug}: blocks`);
    assert.doesNotMatch(work.text, CJK, `${work.slug}: reading-support glosses remain in the canonical text`);
    for (const marker of ["RDFZ Xishan School", "FIRST READ", "QUESTIONS", "This copy carries reading support", "Class copy"]) {
      assert.ok(!work.text.includes(marker), `${work.slug}: class-copy scaffolding remains (${marker})`);
    }
  }
  assert.equal(bySlug.get("the-story-of-an-hour").words, 1013);
  assert.equal(bySlug.get("the-open-window").words, 1208);
  assert.equal(bySlug.get("a-haunted-house").words, 679);
});

test("the extracted openings, endings and gloss-free Woolf text are the stories, not the worksheets", () => {
  const hour = bySlug.get("the-story-of-an-hour").text;
  assert.match(hour, /^Knowing that Mrs\. Mallard was afflicted with a heart trouble/);
  assert.match(hour, /the joy that kills\.$/);
  assert.ok(hour.includes("keyhold"), "the class copy's 1894 Vogue spelling is preserved");
  assert.ok(!hour.includes("Class copy for Q2 Week 12"));

  const window = bySlug.get("the-open-window").text;
  assert.match(window, /^“My aunt will be down presently, Mr\. Nuttel,”/);
  assert.match(window, /Romance at short notice was her speciality\.$/);
  assert.ok(!window.includes("Map the two levels of the story"));
  assert.ok(!window.includes("You are banded on five bands"));

  const house = bySlug.get("a-haunted-house").text;
  assert.match(house, /^Whatever hour you woke there was a door shutting\./);
  assert.match(house, /The light in the heart\."$/);
  assert.ok(house.includes("making sure-a ghostly couple."));
  assert.ok(!house.includes("FIRST READ"));
  assert.ok(!house.includes("Answer all six"));
  assert.ok(!house.includes("The grey tags are map tags"));
});

test("the new authors, Woolf's earlier first-public date and all three work dates are recorded", () => {
  assert.equal(AUTHOR_META["Kate Chopin"].box, "north-america");
  assert.equal(AUTHOR_META["Kate Chopin"].firstPublic, 1894);
  assert.equal(AUTHOR_META["Saki (H. H. Munro)"].box, "england");
  assert.equal(AUTHOR_META["Saki (H. H. Munro)"].firstPublic, 1914);
  assert.equal(AUTHOR_META["Virginia Woolf"].box, "world");
  assert.equal(AUTHOR_META["Virginia Woolf"].firstPublic, 1921);
  assert.deepEqual(
    source.works.map((work) => [work.slug, WORK_DATES[work.slug]?.year, WORK_DATES[work.slug]?.confidence]),
    [["the-story-of-an-hour", 1894, "verified"], ["the-open-window", 1914, "verified"], ["a-haunted-house", 1921, "verified"]],
  );
  for (const work of source.works) {
    assert.equal(WORK_DATES[work.slug].kind, "first-publication");
    assert.ok(WORK_DATES[work.slug].sources.length > 0, `${work.slug}: date sources`);
  }
});

test("the generated reader pages, author pages, shelf cards and search rows point at the stories", () => {
  const shelf = readFileSync(join(ROOT, "shelf", "index.html"), "utf8");
  const search = JSON.parse(readFileSync(join(ROOT, "search-index.json"), "utf8"));
  for (const work of source.works) {
    const indexPage = join(ROOT, "book", work.slug, "index.html");
    const unitPage = join(ROOT, "book", work.slug, "1", "index.html");
    assert.ok(existsSync(indexPage), `missing /book/${work.slug}/`);
    assert.ok(existsSync(unitPage), `missing /book/${work.slug}/1/`);
    const html = readFileSync(unitPage, "utf8");
    assert.ok(html.includes(`data-book="${work.slug}"`), `${work.slug}: unit page is not bound to its book`);
    assert.ok(html.includes("reading-body"), `${work.slug}: unit page has no reading body`);
    assert.ok(html.includes(work.title), `${work.slug}: unit page lacks the title`);
    assert.ok(shelf.includes(work.slug) && shelf.includes(work.title), `${work.slug}: no shelf card`);
    const rows = search.filter((row) => row.href === `/book/${work.slug}/1/`);
    assert.equal(rows.length, 1, `${work.slug}: search rows`);
    assert.equal(rows[0].title, work.title);
    assert.equal(rows[0].author, work.author);
    const ending = {
      "the-story-of-an-hour": "the joy that kills.",
      "the-open-window": "Romance at short notice was her speciality.",
      "a-haunted-house": 'The light in the heart."',
    }[work.slug];
    assert.ok(rows[0].text.endsWith(ending), `${work.slug}: short story should be indexed to its ending, not truncated at 4,000 characters`);
    const writerPage = join(ROOT, "writers", slugify(work.author), "index.html");
    assert.ok(existsSync(writerPage), `${work.slug}: missing author page`);
    assert.ok(readFileSync(writerPage, "utf8").includes(work.title), `${work.slug}: author page lacks the work`);
  }
});
