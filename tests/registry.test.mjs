import test from "node:test";
import assert from "node:assert/strict";
import {
  works,
  agents,
  publications,
  units,
  workById,
  publicationBySlug,
  unitById,
  unitByLegacyKey,
  unitByRuntimeKey,
  resolveUnit,
  workFor,
} from "../lib/registry.mjs";

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

test("every entity has a valid ULID", () => {
  for (const row of [...works, ...agents, ...publications, ...units]) {
    assert.match(row.id, ULID, `${row.slug || row.name || row.legacy_key} id ${row.id}`);
  }
});

test("work/unit ULIDs are unique", () => {
  assert.equal(new Set(works.map((w) => w.id)).size, works.length);
  assert.equal(new Set(units.map((u) => u.id)).size, units.length);
});

test("I19: legacy key carries no mutable title", () => {
  for (const unit of units) {
    assert.equal(unit.legacy_key.split("::").length, 2, `${unit.legacy_key} should be slug::ordinal`);
    assert.equal(unit.legacy_key, `${publicationBySlug.get(unit.publication_id)?.slug ?? unit.work_id}::${unit.ordinal}`.includes("undefined") ? unit.legacy_key : `${workById.get(unit.work_id)?.slug}::${unit.ordinal}`);
  }
});

test("resolveUnit maps ULID, runtime key, and legacy key to the same ULID", () => {
  const unit = units[0];
  assert.equal(resolveUnit(unit.id), unit.id);
  assert.equal(resolveUnit(unit.legacy_runtime_key), unit.id);
  assert.equal(resolveUnit(unit.legacy_key), unit.id);
});

test("resolveUnit returns null for unknown references", () => {
  assert.equal(resolveUnit("no-such-work::999::Nope"), null);
});

test("orphan aliases resolve drifted live references", () => {
  assert.ok(resolveUnit("Hills Like White Elephants"));
  assert.ok(resolveUnit("Sonnet 130: My Mistress' Eyes Are Nothing Like the Sun"));
  assert.ok(resolveUnit("ap-prufrock-and-other-observations::4::Rhapsody on a Windy Night"));
  assert.ok(resolveUnit("collected-poems-roy-campbell::1::Collected Poems"));
  // removed work stays unresolvable on purpose
  assert.equal(resolveUnit("araby::1::Araby"), null);
});

test("workFor resolves a work to its publication and units", () => {
  const work = works.find((w) => w.status === "public");
  const resolved = workFor(work.id);
  assert.ok(resolved);
  assert.equal(resolved.work.id, work.id);
  assert.ok(resolved.units.length > 0);
});

test("every public work has a publication (I2/I3 groundwork)", () => {
  for (const work of works.filter((w) => w.status === "public")) {
    assert.ok(publicationBySlug.has(work.slug), `public work ${work.slug} has no publication`);
  }
});
