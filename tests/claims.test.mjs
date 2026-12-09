import test from "node:test";
import assert from "node:assert/strict";
import { PLOT_ELEMENTS, CRAFT_ELEMENTS, claimTag, isClaimTag, boostActive, createClaim, isReservedClaimTag, claimInSection, canChallengeStatus, samePassage, awardIdFor, claimSettlementScope } from "../lib/claims.mjs";
import { isCheckpointTag, saveCheckpoint } from "../lib/checkpoints.mjs";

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

test("reserved claim tags cannot be mistaken for ordinary notes", () => {
  assert.equal(isReservedClaimTag("claim:section:climax"), true);
  assert.equal(isReservedClaimTag("challenge:section:climax"), true);
  assert.equal(isReservedClaimTag("claim-verdict:section:claim"), true);
  assert.equal(isReservedClaimTag("observation"), false);
  assert.equal(isReservedClaimTag("claim"), false);
});

test("votes and challenges require the target claim's section and unit", () => {
  const claim = { tag: "claim:section-a:climax", unit: "araby::1::Araby" };
  assert.equal(claimInSection(claim, "section-a", "araby::1::Araby"), true);
  assert.equal(claimInSection(claim, "section-b", "araby::1::Araby"), false);
  assert.equal(claimInSection(claim, "section-a", "frankenstein::1::Chapter I"), false);
});

test("settlement requires exact section and unit", () => {
  const claim = { tag: "claim:section-a:climax", unit: "araby::1::Araby" };
  assert.equal(claimSettlementScope(claim, { sectionId: "section-a", unit: "araby::1::Araby" }), true);
  assert.equal(claimSettlementScope(claim, { sectionId: "section-b", unit: "araby::1::Araby" }), false);
  assert.equal(claimSettlementScope(claim, { sectionId: "section-a", unit: "frankenstein::1::Chapter I" }), false);
  assert.equal(claimSettlementScope({ tag: "observation", unit: "araby::1::Araby" }, { sectionId: "section-a", unit: "araby::1::Araby" }), false);
});

test("closed claims cannot be challenged", () => {
  assert.equal(canChallengeStatus("provisional"), true);
  assert.equal(canChallengeStatus("super"), true);
  assert.equal(canChallengeStatus("challenged"), true);
  assert.equal(canChallengeStatus("overturned"), false);
});

test("identical anchors are not a different passage", () => {
  assert.equal(samePassage({ from_word: 4, to_word: 8 }, { from_word: 4, to_word: 8 }), true);
  assert.equal(samePassage({ from_word: 4, to_word: 8 }, { from_word: 5, to_word: 8 }), false);
});

test("award identity is deterministic and role-specific", () => {
  const base = { accountId: "a", unit: "araby::1::Araby", claimId: "c" };
  assert.equal(awardIdFor({ ...base, role: "claim" }), awardIdFor({ ...base, role: "claim" }));
  assert.notEqual(awardIdFor({ ...base, role: "claim" }), awardIdFor({ ...base, role: "upheld" }));
  assert.notEqual(awardIdFor({ ...base, role: "claim" }), awardIdFor({ ...base, accountId: "b", role: "claim" }));
});

test("checkpoint tags are reserved and checkpoint save rejects empty input", async () => {
  assert.equal(isCheckpointTag("checkpoint:jollimo.checkpoint.araby.1.4"), true);
  assert.equal(isCheckpointTag("checkpoint-judgment:abc"), true);
  assert.equal(isCheckpointTag("observation"), false);
  const result = await saveCheckpoint({ id: "reader", role: "pupil" }, { book: "araby", chapter: "1", unit: "araby::1::Araby", key: "", prompt: "", body: "" });
  assert.equal(result.ok, false);
});
