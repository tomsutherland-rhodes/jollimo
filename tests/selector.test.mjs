import test from "node:test";
import assert from "node:assert/strict";
import { units } from "../lib/registry.mjs";
import { selectorFor, selectorResolves, selectorsForNotes, sketch, sketchResolves } from "../lib/selector.mjs";

const unit = units.find((u) => u.text_hash);

test("selectorFor resolves a note's unit reference to a stable unit_id + text_hash", () => {
  const sel = selectorFor({ from: 2, to: 5, quote: "the words" }, unit.legacy_key);
  assert.equal(sel.unit_id, unit.id);
  assert.equal(sel.text_hash, unit.text_hash);
  assert.equal(sel.quote, "the words");
  assert.equal(sel.start, 2);
  assert.equal(sel.end, 5);
});

test("selectorResolves is true when the fingerprint matches the unit", () => {
  const sel = selectorFor({ from: 0, to: 1 }, unit.id);
  assert.ok(selectorResolves(sel));
});

test("selectorResolves is false when the fingerprint drifts", () => {
  const sel = selectorFor({ from: 0, to: 1 }, unit.id);
  sel.text_hash = "deadbeef";
  assert.equal(selectorResolves(sel), false);
});

test("selectorResolves is false for unknown or hash-less units", () => {
  assert.equal(selectorResolves({ unit_id: "01M0000000000000000000000", text_hash: "x" }), false);
  assert.equal(selectorResolves(null), false);
});

test("selectorsForNotes attaches a selector to every note", () => {
  const notes = [{ unit: unit.legacy_runtime_key, from: 0, to: 3 }, { unit: "missing::1::Nope", from: 0, to: 1 }];
  const out = selectorsForNotes(notes);
  assert.equal(out[0].selector.unit_id, unit.id);
  assert.equal(out[1].selector.unit_id, null);
  assert.equal(selectorResolves(out[0].selector), true);
  assert.equal(selectorResolves(out[1].selector), false);
});

test("I21 — a sketch resolves when it has an annotation and a resolving selector", () => {
  const sel = selectorFor({ from: 0, to: 1 }, unit.id);
  const s = sketch({ id: "s1", annotation_id: "a1", selector_id: "sel1", strokes: [{ points: [[0, 0], [1, 1]] }] });
  assert.ok(sketchResolves(s, sel));
  assert.equal(sketchResolves(s, null), false);
  assert.equal(sketchResolves(sketch({ id: "s2", annotation_id: null, selector_id: "sel1" }), sel), false);
});
