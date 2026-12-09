import test from "node:test";
import assert from "node:assert/strict";
import { CATALOGUE } from "../lib/catalogue.mjs";

test("catalogue slugs and poem units are unique", () => {
  const slugs = CATALOGUE.map((book) => book.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.equal(slugs.includes("theres-a-certain-slant-of-light"), false);
  assert.equal(slugs.includes("certain-slant-of-light"), true);
});
