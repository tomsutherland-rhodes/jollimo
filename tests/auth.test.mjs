import test from "node:test";
import assert from "node:assert/strict";

process.env.DOOR_SECRET = "ci-test-secret";
process.env.DOOR_SEAL_SECRET = "ci-test-seal-secret";

const { sealCode, openCode, identifierFor } = await import("../lib/auth.mjs");

test("six-digit codes round-trip through the seal", () => {
  const sealed = sealCode("138725");
  assert.notEqual(sealed, "138725");
  assert.equal(openCode(sealed), "138725");
});

test("identifier hashes are deterministic and not the raw code", () => {
  const first = identifierFor("138725");
  assert.equal(first, identifierFor("138725"));
  assert.notEqual(first, "138725");
  assert.equal(first.length, 64);
});

test("identifiers ignore surrounding whitespace", () => {
  assert.equal(identifierFor(" 138725 "), identifierFor("138725"));
});
