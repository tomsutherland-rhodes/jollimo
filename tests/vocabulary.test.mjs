import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VOCABULARY, RETIRED_UI_LABELS } from "../lib/vocabulary.mjs";

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("approved vocabulary is the code contract", () => {
  assert.equal(VOCABULARY.roles.clubLead.label, "Club Lead");
  assert.equal(VOCABULARY.places.club.label, "Club");
  assert.equal(VOCABULARY.places.circle.label, "Circle");
  assert.equal(VOCABULARY.annotations.annotation.label, "Annotation");
  assert.equal(VOCABULARY.annotations.reply.label, "Reply");
  assert.equal(VOCABULARY.annotations.shared.label, "Shared");
  assert.equal(VOCABULARY.reading.text.label, "Text");
  assert.equal(VOCABULARY.reading.part.label, "Part");
  assert.equal(RETIRED_UI_LABELS.topComments, "Use Top annotations");
});

test("reader-facing surfaces do not use retired labels", () => {
  const readerLive = file("reader-live.js");
  assert.doesNotMatch(readerLive, />Club <span/);
  assert.doesNotMatch(readerLive, /Class field/);
  const publicView = file("lib/reader-public-view.mjs");
  assert.doesNotMatch(publicView, /top comments/);
  assert.doesNotMatch(publicView, /shared comments/);
  const views = file("lib/views.mjs");
  assert.doesNotMatch(views, /Create group/);
  assert.doesNotMatch(views, /Group code/);
  assert.doesNotMatch(views, /Delete this room/);
  assert.doesNotMatch(views, /Delete room/);
  const circles = file("lib/clubs-view.mjs");
  assert.doesNotMatch(circles, /Create club/);
  assert.doesNotMatch(circles, /Club board/);
  const leads = file("lib/operator-leads-view.mjs");
  assert.doesNotMatch(leads, /created a room/);
});

test("the human vocabulary and V2 data target name the approved terms", () => {
  const vocabulary = file("docs/VOCABULARY.md");
  assert.match(vocabulary, /Option A/);
  assert.match(vocabulary, /Circle/);
  assert.match(vocabulary, /Annotation/);
  const v2 = file("docs/ONTOLOGY-V2.md");
  assert.match(v2, /Circle and CircleMembership/);
  assert.match(v2, /`clubs` \| `Circle`/);
});
