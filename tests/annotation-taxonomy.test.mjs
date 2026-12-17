import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ANNOTATION_FAMILIES,
  LEGACY_LENS_ALIASES,
  isAnnotationFamily,
  isKnownAnnotationPair,
  isKnownAnnotationSubtype,
  annotationTaxonomyClientPayload,
} from "../lib/annotation-taxonomy.mjs";
import { NOTE_TAGS } from "../lib/tags.mjs";

const root = path.resolve(import.meta.dirname, "..");
const migration = readFileSync(path.join(root, "scripts/migrations/2026-12-17-reader-annotation-subtypes.sql"), "utf8");
const chapter = readFileSync(path.join(root, "rebuild-src/src/pages/book/[slug]/[chapter].astro"), "utf8");

test("reader literary annotation families are the Hulu literature and argument vocabularies", () => {
  assert.deepEqual(Object.keys(ANNOTATION_FAMILIES).sort(), ["argument", "literature"]);
  assert.deepEqual([...ANNOTATION_FAMILIES.literature.subtypes], [
    "character", "setting", "plot", "conflict", "theme", "narration", "structure_form",
    "foreshadowing", "figurative_language", "imagery", "sound_devices", "symbolism",
    "irony", "motif", "allusion", "tone", "mood", "diction", "syntax", "lineation", "context",
  ]);
  assert.deepEqual([...ANNOTATION_FAMILIES.argument.subtypes], [
    "thesis", "commentary", "line_of_reasoning", "organisation", "sophistication",
  ]);
});

test("annotation subtype is optional but must belong to its family", () => {
  assert.equal(isAnnotationFamily("literature"), true);
  assert.equal(isAnnotationFamily("argument"), true);
  assert.equal(isAnnotationFamily("Character"), false);
  assert.equal(isKnownAnnotationSubtype("literature", ""), true);
  assert.equal(isKnownAnnotationSubtype("literature", "theme"), true);
  assert.equal(isKnownAnnotationSubtype("literature", "thesis"), false);
  assert.equal(isKnownAnnotationSubtype("argument", "line_of_reasoning"), true);
  assert.equal(isKnownAnnotationPair("literature", "theme"), true);
  assert.equal(isKnownAnnotationPair("literature", "thesis"), false);
  assert.equal(isKnownAnnotationPair("Character", ""), true);
  assert.equal(isKnownAnnotationPair("Character", "character"), false);
});

test("every legacy lens alias points at a real family/subtype pair", () => {
  for (const [legacy, target] of Object.entries(LEGACY_LENS_ALIASES)) {
    assert.ok(NOTE_TAGS.includes(legacy), `legacy lens missing: ${legacy}`);
    assert.equal(isAnnotationFamily(target.tag), true);
    assert.equal(isKnownAnnotationSubtype(target.tag, target.subtype), true);
  }
  assert.equal(LEGACY_LENS_ALIASES.Character.tag, "literature");
  assert.equal(LEGACY_LENS_ALIASES.Interpretation.tag, "argument");
});

test("reader page and migration expose the new subtype controls and constraints", () => {
  const payload = annotationTaxonomyClientPayload();
  assert.equal(payload.literature.subtypes.length, 21);
  assert.equal(payload.argument.subtypes.length, 5);
  assert.match(chapter, /id="annotation-taxonomy"/);
  assert.match(chapter, /name="subtype"/);
  assert.match(migration, /add column if not exists subtype text/);
  for (const family of Object.keys(ANNOTATION_FAMILIES)) {
    assert.match(migration, new RegExp(`'${family}'`));
  }
  assert.match(migration, /notes_subtype_controlled/);
});
