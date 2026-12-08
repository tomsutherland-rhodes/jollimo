import test from "node:test";
import assert from "node:assert/strict";
import { cleanVocabularyWord, isVocabularyWord } from "../lib/vocabulary.mjs";

test("vocabulary keys strip selection punctuation", () => {
  assert.equal(cleanVocabularyWord("operation,"), "operation");
  assert.equal(cleanVocabularyWord("pads."), "pads");
  assert.equal(cleanVocabularyWord("amused."), "amused");
  assert.equal(cleanVocabularyWord("bright?”"), "bright");
  assert.equal(cleanVocabularyWord("cervezas,”"), "cervezas");
  assert.equal(cleanVocabularyWord("communicant_"), "communicant");
});

test("vocabulary keys reject merged or multi-word selections", () => {
  assert.equal(isVocabularyWord("stationtrain station"), false);
  assert.equal(isVocabularyWord("imperturbablecalm and not easily upset"), false);
  assert.equal(isVocabularyWord("two words"), false);
});

test("vocabulary keys accept single words, apostrophes, hyphens and Chinese", () => {
  assert.equal(isVocabularyWord("operation"), true);
  assert.equal(isVocabularyWord("don't"), true);
  assert.equal(isVocabularyWord("well-made"), true);
  assert.equal(isVocabularyWord("火车站"), true);
});
