import test from "node:test";
import assert from "node:assert/strict";
import {
  ATLAS_AUTHORS,
  ATLAS_WORKS,
  BOXES,
  authorBoxFor,
  boxBySlug,
  completionFor,
  galaxyFor,
  lightFor,
  moonRadius,
  systemFor,
} from "../lib/atlas-data.mjs";
import { AUTHOR_META, WORK_DATES } from "../lib/catalogue-meta.mjs";
import { readFor } from "../lib/reading-state.mjs";
import { atlasGalaxyView, atlasSystemView } from "../lib/atlas-view.mjs";

const work = ATLAS_WORKS.find((entry) => entry.book === "ozymandias");
const requirement = { unit: work.unitKeys[0], leaf: 0, need: 100 };

test("the Atlas has ten open systems and every catalogue work", () => {
  assert.equal(BOXES.length, 10);
  assert.equal(ATLAS_WORKS.length, 822);
});

test("Oceana is Australia and New Zealand", () => {
  const oceana = systemFor(boxBySlug("oceana"), [], []);
  assert.equal(oceana.scope, "Australia and New Zealand");
  assert.equal(oceana.authors.length, 12);
  assert.equal(oceana.works.length, 15);
});

test("Near East and Far East are distinct open systems", () => {
  const systems = galaxyFor([], []);
  assert.equal(systems.length, 10);
  const near = systems.find((box) => box.slug === "near-east");
  const far = systems.find((box) => box.slug === "far-east");
  assert.equal(near.authors, 10);
  assert.equal(near.works, 10);
  assert.equal(far.authors, 7);
  assert.equal(far.works, 7);
  assert.ok(systems.every((box) => box.light >= 0.15));
  assert.ok(systems.every((box) => !Object.hasOwn(box, "status")));
});

test("completion and light are separate", () => {
  assert.equal(completionFor(work, [], []), 0);
  assert.equal(completionFor(work, [{ unit: work.unitKeys[0], leaf: 0, seconds: 50 }], [requirement]), 0.5);
  assert.equal(lightFor(0), 0.16);
  assert.ok(lightFor(1) > lightFor(0.5));
});

test("read is a threshold, while brightness stays continuous", () => {
  const at79 = readFor(work, [{ unit: work.unitKeys[0], leaf: 0, seconds: 79 }], [requirement]);
  const at80 = readFor(work, [{ unit: work.unitKeys[0], leaf: 0, seconds: 80 }], [requirement]);
  assert.equal(at79.completion, 0.79);
  assert.equal(at79.read, false);
  assert.equal(at80.completion, 0.8);
  assert.equal(at80.read, true);
});

test("every author has one metadata record and no unlisted author falls into World", () => {
  assert.equal(Object.keys(AUTHOR_META).length, ATLAS_AUTHORS.length);
  assert.ok(ATLAS_AUTHORS.every((author) => AUTHOR_META[author.name]?.box === author.box));
  assert.equal(authorBoxFor("Anonymous"), "england");
  assert.throws(() => authorBoxFor("An Author Who Is Not In The Manifest"), /metadata missing/i);
});

test("dated works carry a source and confidence", () => {
  const dated = ATLAS_WORKS.filter((entry) => entry.year !== null);
  assert.equal(dated.length, 729);
  assert.ok(dated.every((entry) => WORK_DATES[entry.book]?.year === entry.year));
  assert.ok(dated.every((entry) => ["verified", "probable"].includes(WORK_DATES[entry.book]?.confidence)));
  assert.ok(dated.every((entry) => Array.isArray(WORK_DATES[entry.book]?.sources)));
  assert.ok(ATLAS_WORKS.filter((entry) => entry.year === null).every((entry) => entry.undated));
  assert.equal(ATLAS_WORKS.filter((entry) => entry.dateConfidence === "verified").length, 144);
});

test("every author and work is present in the system data", () => {
  const england = systemFor(BOXES[0], [], []);
  assert.equal(england.works.length, ATLAS_AUTHORS.filter((author) => author.box === "england").reduce((sum, author) => sum + author.works.length, 0));
  assert.ok(england.works.every((entry) => entry.light === 0.16));
  assert.ok(england.authors.every((author) => author.works.length > 0));
});

test("Caribbean writers sit in North America", () => {
  const names = ["Claude McKay", "Michel Maxwell Philip", "Mary Prince"];
  assert.ok(names.every((name) => authorBoxFor(name) === "north-america"));
  assert.ok(ATLAS_AUTHORS.filter((author) => author.box === "africana").every((author) => !names.includes(author.name)));
});

test("Irish writers sit in Ireland", () => {
  const names = ["James Joyce", "Oscar Wilde", "W. B. Yeats", "Jonathan Swift", "Bram Stoker", "George Bernard Shaw", "J. M. Synge"];
  assert.ok(names.every((name) => authorBoxFor(name) === "ireland"));
});

test("the old USA route still resolves to North America", () => {
  assert.equal(boxBySlug("usa")?.slug, "north-america");
  assert.equal(boxBySlug("north-america")?.short, "North America");
});

test("the old England route resolves to England", () => {
  assert.equal(boxBySlug("great-britain")?.slug, "england");
  assert.equal(boxBySlug("uk")?.slug, "england");
  assert.equal(boxBySlug("england")?.short, "England");
});

test("the old Africa route resolves to Africana", () => {
  assert.equal(boxBySlug("africa")?.slug, "africana");
  assert.equal(boxBySlug("africana")?.short, "Africana");
});

test("the old India route resolves to Near East", () => {
  assert.equal(boxBySlug("india")?.slug, "near-east");
  assert.equal(boxBySlug("near-east")?.short, "Near East");
});

test("the old Australia and Australasia routes resolve to Oceana", () => {
  assert.equal(boxBySlug("australia")?.slug, "oceana");
  assert.equal(boxBySlug("australasia")?.slug, "oceana");
  assert.equal(boxBySlug("oceana")?.short, "Oceana");
});

test("author planets are ordered by different first-public years", () => {
  const usa = systemFor(boxBySlug("north-america"), [], []);
  const years = usa.authors.map((author) => author.earliest).filter(Boolean);
  assert.ok(years.length >= 10);
  assert.ok(new Set(years).size >= 8);
  assert.ok(Math.min(...years) < Math.max(...years));
});

test("reading raises the light of the work and its author", () => {
  const before = systemFor(BOXES[0], [], []);
  const after = systemFor(
    BOXES[0],
    [{ unit: work.unitKeys[0], leaf: 0, seconds: 100 }],
    [requirement],
  );
  const beforeWork = before.works.find((entry) => entry.book === work.book);
  const afterWork = after.works.find((entry) => entry.book === work.book);
  assert.ok(afterWork.light > beforeWork.light);
  assert.ok(after.light > before.light);
});

test("moon size remains length, not importance", () => {
  assert.equal(moonRadius(100), 5);
  assert.equal(moonRadius(100000), 18);
});

test("the galaxy view shows ten open systems and no gate", () => {
  const html = atlasGalaxyView({ boxes: galaxyFor([], []) });
  assert.match(html, /class="atlas-search" href="\/search"/);
  assert.match(html, /England/);
  assert.match(html, /Ireland/);
  assert.match(html, /Scotland/);
  assert.match(html, /Wales/);
  assert.match(html, /North America/);
  assert.match(html, /Africana/);
  assert.match(html, /Oceana/);
  assert.match(html, /Near East/);
  assert.match(html, /Far East/);
  assert.match(html, /World/);
  assert.doesNotMatch(html, /gateway/i);
  assert.doesNotMatch(html, /clearance/i);
});

test("the Atlas opens to guests with a pen-name invitation", () => {
  const html = atlasGalaxyView({ boxes: galaxyFor([], []), guest: true });
  assert.match(html, /The map is open/);
  assert.match(html, /Make a pen name/);
  assert.doesNotMatch(html, /href="\/login\?next=\/atlas"/);
});

test("the system view includes unread works and never locks them", () => {
  const england = systemFor(BOXES[0], [], []);
  const html = atlasSystemView({ box: BOXES[0], authors: england.authors });
  assert.match(html, /Ozymandias/);
  assert.match(html, /Ode to a Nightingale/);
  assert.match(html, /The Tyger/);
  assert.doesNotMatch(html, /disabled/);
  assert.doesNotMatch(html, /clearance/i);
});
