import test from "node:test";
import assert from "node:assert/strict";
import { PLOT_ELEMENTS, CRAFT_ELEMENTS, claimTag, isClaimTag, boostActive, createClaim } from "../lib/claims.mjs";

test("claim elements cover plot and craft", () => {
  assert.equal(PLOT_ELEMENTS.length, 6);
  assert.equal(CRAFT_ELEMENTS.length, 14);
  assert.equal(new Set([...PLOT_ELEMENTS, ...CRAFT_ELEMENTS]).size, 20);
});

test("claim tags are distinguishable from ordinary notes", () => {
  const tag = claimTag("section-id", "climax");
  assert.equal(tag, "claim:section-id:climax");
  assert.equal(isClaimTag(tag), true);
  assert.equal(isClaimTag("note"), false);
});

test("boost is inclusive at 19:00 and exclusive at 19:30 Shanghai", () => {
  assert.equal(boostActive(new Date("2026-12-07T10:59:00Z")), false);
  assert.equal(boostActive(new Date("2026-12-07T11:00:00Z")), true);
  assert.equal(boostActive(new Date("2026-12-07T11:29:00Z")), true);
  assert.equal(boostActive(new Date("2026-12-07T11:30:00Z")), false);
});

test("claims reject a loose anchor before touching the class roster", async () => {
  const result = await createClaim(
    { id: "reader", role: "pupil" },
    {
      sectionId: "section",
      book: "araby",
      chapter: "1",
      unit: "araby::1::Araby",
      element: "climax",
      from: -1,
      to: -1,
      quote: "",
      body: "The moment the story turns, anchored to nothing.",
    },
  );
  assert.equal(result.ok, false);
  assert.match(result.error, /anchored|Choose a word/i);
});
