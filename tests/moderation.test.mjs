import test from "node:test";
import assert from "node:assert/strict";
import { screen } from "../lib/moderation.mjs";
import { looksLikeGlossRule } from "../lib/moderation-qwen.mjs";

test("classroom @mentions are not personal information", () => {
  const result = screen("@Great Beagle -> does the word burn turn the image into a metaphor");
  assert.deepEqual(result.categories, []);
  assert.equal(result.urgent, false);
});

test("external contact details are still flagged", () => {
  const result = screen("add me on snap: ghostkid99");
  assert.ok(result.categories.includes("personal_info"));
  assert.equal(result.urgent, true);
});

test("phone numbers are still flagged", () => {
  const result = screen("call me on 13800138000");
  assert.ok(result.categories.includes("personal_info"));
});

test("literary death is not self-harm", () => {
  const result = screen("The character's death in chapter four is the turn of the poem.");
  assert.deepEqual(result.categories, []);
});

test("the offline gloss rule does not catch ordinary hyphenated notes", () => {
  assert.equal(looksLikeGlossRule("The two-part image is doing the work here."), false);
  assert.equal(looksLikeGlossRule("Two-phase UI annotation 1797400234111"), false);
  assert.equal(looksLikeGlossRule("pittance - a very small amount of money"), true);
});
