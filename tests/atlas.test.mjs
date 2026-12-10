import test from "node:test";
import assert from "node:assert/strict";
import {
  BOXES,
  ENGLAND_WORKS,
  GATEWAY_WORK,
  WORK_ATTENTION_SECONDS,
  WORK_COMPLETION,
  completionFor,
  moonRadius,
  progressFor,
} from "../lib/atlas-data.mjs";
import { atlasGalaxyView, atlasGatewayView, atlasSystemView } from "../lib/atlas-view.mjs";

const requirements = (work, need = 100) => [
  { unit: work.unitKey, leaf: 0, need },
];
const reading = (work, seconds) => [{ unit: work.unitKey, leaf: 0, seconds }];
const attention = (work, seconds) => [{ book: work.book, unit: work.unitKey, seconds }];

test("the Atlas has six stars and England is the only active signal", () => {
  assert.equal(BOXES.length, 6);
  assert.equal(BOXES.filter((box) => box.status === "active").map((box) => box.slug).join(","), "england");
  assert.ok(GATEWAY_WORK);
  assert.equal(GATEWAY_WORK.book, "ozymandias");
});

test("England has twelve dated poems for the first slice", () => {
  assert.equal(ENGLAND_WORKS.length, 12);
  assert.ok(ENGLAND_WORKS.every((work) => work.year > 1500 && work.words > 0));
  assert.ok(ENGLAND_WORKS.every((work) => typeof work.author === "string" && work.author.includes("-")));
});

test("moon size is compressed and bounded", () => {
  assert.equal(moonRadius(100), 5);
  assert.equal(moonRadius(100000), 18);
  assert.ok(moonRadius(1000) < moonRadius(10000));
});

test("completion uses leaf requirements, not raw seconds", () => {
  const work = ENGLAND_WORKS.find((entry) => entry.book === "poem-john-keats-to-autumn");
  assert.equal(completionFor(work, reading(work, 50), requirements(work, 100)), 0.5);
  assert.equal(completionFor(work, reading(work, 200), requirements(work, 100)), 1);
});

test("a normal moon needs 60% and 45 seconds", () => {
  const work = ENGLAND_WORKS.find((entry) => entry.book === "poem-william-blake-the-tyger");
  const base = {
    reading: reading(work, 60),
    reqs: requirements(work, 100),
    attention: attention(work, 44),
  };
  assert.equal(progressFor(work, base.reading, base.reqs, base.attention).discovered, false);
  base.attention = attention(work, WORK_ATTENTION_SECONDS);
  assert.equal(progressFor(work, base.reading, base.reqs, base.attention).completion, WORK_COMPLETION);
  assert.equal(progressFor(work, base.reading, base.reqs, base.attention).discovered, true);
});

test("the gateway needs 80% and five minutes", () => {
  const work = GATEWAY_WORK;
  assert.equal(progressFor(work, reading(work, 80), requirements(work, 100), attention(work, 299)).discovered, false);
  assert.equal(progressFor(work, reading(work, 79), requirements(work, 100), attention(work, 300)).discovered, false);
  assert.equal(progressFor(work, reading(work, 80), requirements(work, 100), attention(work, 300)).discovered, true);
});

test("the galaxy view contains six systems and no works", () => {
  const html = atlasGalaxyView({ boxes: BOXES, clearance: null });
  assert.match(html, /England/);
  assert.match(html, /World/);
  assert.doesNotMatch(html, /Ozymandias/);
});

test("an empty system view sends no undiscovered titles to the client", () => {
  const html = atlasSystemView({
    box: BOXES[0],
    authors: [],
    gateway: GATEWAY_WORK,
    clearance: { box: "england" },
  });
  assert.match(html, /England/);
  assert.doesNotMatch(html, /Ode to a Nightingale/);
  assert.doesNotMatch(html, /The Tyger/);
});

test("the gateway view refuses entry until the reading is complete", () => {
  const html = atlasGatewayView({
    box: BOXES[0],
    work: GATEWAY_WORK,
    author: { name: "Percy Bysshe Shelley" },
    progress: { attention: 10, completion: 0.1, discovered: false },
    clearance: null,
  });
  assert.match(html, /Ozymandias/);
  assert.match(html, /Read Ozymandias/);
  assert.match(html, /Reading in progress/);
});

test("a finished poem shows the remaining reading time, not a dead button", () => {
  const html = atlasGatewayView({
    box: BOXES[0],
    work: GATEWAY_WORK,
    author: { name: "Percy Bysshe Shelley" },
    progress: { attention: 50, completion: 1, discovered: false },
    clearance: null,
  });
  assert.match(html, /Text read\. 4 minutes of reading remaining\./);
  assert.match(html, /Return to Ozymandias/);
});
