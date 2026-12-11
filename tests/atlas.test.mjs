import test from "node:test";
import assert from "node:assert/strict";
import {
  ATLAS_AUTHORS,
  ATLAS_WORKS,
  BOXES,
  boxBySlug,
  completionFor,
  galaxyFor,
  lightFor,
  moonRadius,
  systemFor,
} from "../lib/atlas-data.mjs";
import { atlasGalaxyView, atlasSystemView } from "../lib/atlas-view.mjs";

const work = ATLAS_WORKS.find((entry) => entry.book === "ozymandias");
const requirement = { unit: work.unitKeys[0], leaf: 0, need: 100 };

test("the Atlas has six open systems and every catalogue work", () => {
  assert.equal(BOXES.length, 6);
  assert.equal(ATLAS_WORKS.length, 579);
});

test("Africana now carries Plaatje, Schreiner, Bosman and FitzPatrick", () => {
  const africana = systemFor(boxBySlug("africana"), [], []);
  assert.equal(africana.authors.length, 4);
  assert.equal(africana.works.length, 5);
  assert.deepEqual(africana.authors.map((author) => author.name).sort(), [
    "Herman Charles Bosman", "J. Percy FitzPatrick", "Olive Schreiner", "Solomon T. Plaatje",
  ]);
});

test("Oceana and Near East remain open and empty", () => {
  const systems = galaxyFor([], []);
  assert.equal(systems.length, 6);
  assert.ok(systems.every((box) => box.light >= 0.15));
  assert.ok(systems.every((box) => !Object.hasOwn(box, "status")));
});

test("completion and light are separate", () => {
  assert.equal(completionFor(work, [], []), 0);
  assert.equal(completionFor(work, [{ unit: work.unitKeys[0], leaf: 0, seconds: 50 }], [requirement]), 0.5);
  assert.equal(lightFor(0), 0.16);
  assert.ok(lightFor(1) > lightFor(0.5));
});

test("every author and work is present in the system data", () => {
  const england = systemFor(BOXES[0], [], []);
  assert.equal(england.works.length, ATLAS_AUTHORS.filter((author) => author.box === "great-britain").reduce((sum, author) => sum + author.works.length, 0));
  assert.ok(england.works.every((entry) => entry.light === 0.16));
  assert.ok(england.authors.every((author) => author.works.length > 0));
});

test("the old USA route still resolves to North America", () => {
  assert.equal(boxBySlug("usa")?.slug, "north-america");
  assert.equal(boxBySlug("north-america")?.short, "North America");
});

test("the old England route resolves to Great Britain", () => {
  assert.equal(boxBySlug("england")?.slug, "great-britain");
  assert.equal(boxBySlug("great-britain")?.short, "Great Britain");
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
  const usa = systemFor(BOXES[1], [], []);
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

test("the galaxy view shows six open systems and no gate", () => {
  const html = atlasGalaxyView({ boxes: galaxyFor([], []) });
  assert.match(html, /Great Britain/);
  assert.match(html, /North America/);
  assert.match(html, /Africana/);
  assert.match(html, /Oceana/);
  assert.match(html, /Near East/);
  assert.match(html, /World/);
  assert.doesNotMatch(html, /gateway/i);
  assert.doesNotMatch(html, /clearance/i);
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
