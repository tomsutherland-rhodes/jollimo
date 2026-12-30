import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { completionFor, workOfBook } from "../lib/reading-state.mjs";

const work = {
  book: "demo",
  unitKeys: ["demo::1", "demo::2"],
  legacyUnitKeys: ["demo::1::One", "demo::2::Two"],
};
const requirements = [
  { unit: "demo::1", leaf: 0, need: 100 },
  { unit: "demo::2", leaf: 0, need: 100 },
];

test("a work with missing requirements is not counted as read", () => {
  assert.equal(completionFor(work, [{ unit: "demo::1::One", leaf: 0, seconds: 500 }], [requirements[0]]), 0);
});

test("canonical and composite requirement rows count once, not twice", () => {
  const duplicates = [...requirements, { unit: "demo::1::One", leaf: 0, need: 100 }];
  assert.equal(completionFor(work, [{ unit: "demo::2::Two", leaf: 0, seconds: 100 }], duplicates), 0.5);
});

test("legacy multi-leaf reading seconds are combined into the unit's single requirement", () => {
  const legacyRows = [
    { unit: "demo::1::One", leaf: 0, seconds: 40 },
    { unit: "demo::1::One", leaf: 1, seconds: 60 },
    { unit: "demo::2::Two", leaf: 0, seconds: 100 },
  ];
  assert.equal(completionFor(work, legacyRows, requirements), 1);
});

test("the reader can never write a global leaf requirement", () => {
  const gateway = readFileSync(new URL("../lib/gateway.mjs", import.meta.url), "utf8");
  const start = gateway.indexOf('if (url.pathname === "/beat" && req.method === "POST")');
  const end = gateway.indexOf('if (url.pathname === "/beat-offline"', start);
  assert.ok(start > 0 && end > start);
  const beat = gateway.slice(start, end);
  assert.doesNotMatch(beat, /upsertLeafRequirements/);
  assert.match(beat, /catalogueUnit\(candidate\)/);
  assert.match(beat, /That reading unit is not recognised/);
});

test("a novel-pack title cannot be re-parented under another book's unit key", () => {
  const gateway = readFileSync(new URL("../lib/gateway.mjs", import.meta.url), "utf8");
  const beatStart = gateway.indexOf('if (url.pathname === "/beat" && req.method === "POST")');
  const beatEnd = gateway.indexOf('if (url.pathname === "/beat-offline"', beatStart);
  const beat = gateway.slice(beatStart, beatEnd);
  // Prefixed keys must exist in the catalogue; they do not fall through to the
  // novel pack's title-only lookup.
  assert.match(beat, /if \(book\) \{[\s\S]*?catalogue = catalogueUnit\(candidate\);[\s\S]*?if \(!catalogue\) return json\(400/);
  assert.match(beat, /const data = catalogue \? null : leavesOf\(unit\)/);
  const readStart = gateway.indexOf('if (url.pathname === "/read")');
  const readEnd = gateway.indexOf('if (url.pathname === "/state")', readStart);
  const read = gateway.slice(readStart, readEnd);
  assert.match(read, /includes\("::"\)/);
});

test("writer routes re-check class membership of the note or definition", () => {
  const gateway = readFileSync(new URL("../lib/gateway.mjs", import.meta.url), "utf8");
  assert.match(gateway, /const sharedNoteForViewer = async/);
  for (const route of ["/vote", "/reply", "/lift", "/trace"]) {
    const start = gateway.indexOf(`if (url.pathname === "${route}" && req.method === "POST")`);
    assert.ok(start > 0, `missing ${route}`);
    const next = gateway.indexOf('if (url.pathname ===', start + 10);
    const block = gateway.slice(start, next > 0 ? next : start + 2500);
    assert.match(block, /sharedNoteForViewer/, `${route} must verify the note is shared and in the viewer's class`);
  }
  assert.match(gateway, /\/social-delete[\s\S]*?viewerCanAccessNote/);
});
