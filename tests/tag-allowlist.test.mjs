import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NOTE_TAGS, NOTE_TAG_PREFIXES, isKnownNoteTag } from "../lib/tags.mjs";

const root = path.resolve(import.meta.dirname, "..");
const migration = readFileSync(path.join(root, "scripts/migrations/2026-12-09-controlled-tags.sql"), "utf8");
const chapter = readFileSync(path.join(root, "rebuild-src/src/pages/book/[slug]/[chapter].astro"), "utf8");
const notes = readFileSync(path.join(root, "lib/notes.js"), "utf8");

function quotedValues(block) {
  return [...block.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}

const lensBlock = chapter.slice(chapter.indexOf("const commentaryLenses"), chapter.indexOf("const group ="));
const lensTags = [...lensBlock.matchAll(/\[([^\]]+)\]/g)]
  .flatMap((match) => quotedValues(match[1]));
const genreBlock = notes.slice(notes.indexOf("const GENRES = {"), notes.indexOf("// units.json calls a play"));
const genreTags = [...genreBlock.matchAll(/tags:\s*\[([^\]]+)\]/g)]
  .flatMap((match) => quotedValues(match[1]));
const glossBlock = notes.slice(notes.indexOf("const TAG_GLOSS = {"), notes.indexOf("const GENRES = {"));
const glossTags = [...glossBlock.matchAll(/^\s{4}([a-z]+):/gm)].map((match) => match[1]);

test("every UI-emitted lens/chip tag is in the shared registry and migration", () => {
  const uiTags = new Set([...lensTags, ...genreTags, ...glossTags]);
  assert.ok(uiTags.size >= 30, `only parsed ${uiTags.size} UI tags`);
  for (const tag of uiTags) {
    assert.ok(NOTE_TAGS.includes(tag), `registry missing UI tag: ${tag}`);
    assert.ok(migration.includes(`'${tag.replaceAll("'", "''")}'`), `migration missing UI tag: ${tag}`);
  }
});

test("migration covers every shared tag and system prefix", () => {
  for (const tag of NOTE_TAGS) assert.ok(migration.includes(`'${tag.replaceAll("'", "''")}'`), `migration missing ${tag}`);
  for (const prefix of NOTE_TAG_PREFIXES) assert.ok(migration.includes(`like '${prefix}%'`), `migration missing prefix ${prefix}`);
  assert.equal(isKnownNoteTag("Speaker note"), true);
  assert.equal(isKnownNoteTag("Dramatic irony"), true);
  assert.equal(isKnownNoteTag("banner_choice"), true);
  assert.equal(isKnownNoteTag("not-a-real-tag"), false);
});
