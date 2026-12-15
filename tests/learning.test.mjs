import test from "node:test";
import assert from "node:assert/strict";
import { publications, units, resolveUnit } from "../lib/registry.mjs";
import {
  assignment,
  claim,
  challenge,
  verdict,
  claimFromNote,
  challengeFromNote,
  assignmentIsValid,
  claimIsValid,
  challengeIsValid,
  verdictIsValid,
} from "../lib/learning.mjs";

const pub = publications.find((p) => p.status === "active");
const pubUnits = units.filter((u) => u.publication_id === pub.id);
const unit = pubUnits[0];
const ordinals = pubUnits.map((u) => u.ordinal);

test("I12 — a valid assignment references a real publication and unit span", () => {
  const a = assignment({ id: "a1", club_id: "c1", publication_id: pub.id, unit_start: ordinals[0], unit_end: ordinals[ordinals.length - 1], title: "Read it", created_by: "t1" });
  assert.ok(assignmentIsValid(a));
});

test("I12 — assignment with a bogus publication or inverted span fails", () => {
  assert.equal(assignmentIsValid(assignment({ id: "a2", club_id: "c1", publication_id: "nope", unit_start: 1, unit_end: 2, title: "x", created_by: "t" })), false);
  assert.equal(assignmentIsValid(assignment({ id: "a3", club_id: "c1", publication_id: pub.id, unit_start: 5, unit_end: 2, title: "x", created_by: "t" })), false);
});

test("I13 — claimFromNote resolves the unit and keeps the element", () => {
  const note = { id: "n1", tag: `claim:c1:rising`, unit: unit.legacy_runtime_key, account_id: "u1" };
  const c = claimFromNote(note);
  assert.ok(c);
  assert.equal(c.element, "rising");
  assert.equal(c.unit_id, unit.id);
  assert.ok(claimIsValid(c));
});

test("I13 — a claim with an unknown element fails", () => {
  assert.equal(claimIsValid(claim({ id: "c1", club_id: "c1", unit_id: unit.id, element: "nonsense", created_by: "u" })), false);
});

test("I14 — challenge/verdict reference a claim", () => {
  const ch = challengeFromNote({ id: "ch1", tag: "challenge:c1:rising", unit: unit.legacy_key, account_id: "u2", body: "no", thread_id: "claim-1" });
  assert.equal(ch.claim_id, "claim-1");
  assert.ok(challengeIsValid(ch));
  assert.ok(verdictIsValid(verdict({ id: "v1", claim_id: "claim-1", verdict: "sustained", decided_by: "u3" })));
  assert.equal(verdictIsValid(verdict({ id: "v2", claim_id: "claim-1", verdict: "maybe", decided_by: "u3" })), false);
});
