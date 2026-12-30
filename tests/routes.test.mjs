import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { unitMatchesAssignment } from "../lib/assignment-match.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const rewrites = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")).rewrites || [];

test("every claim route has a route door", () => {
  const required = ["/claims", "/claim-element", "/claim-vote", "/claim-challenge", "/claim-settle", "/checkpoint-save", "/checkpoint-judgment", "/checkpoint-draft", "/console/checkpoints", "/console/reports", "/console/release", "/clubs/board", "/operator-2fa", "/board-answer", "/board-comment", "/board-vote", "/board-report", "/board-remove", "/board-lock", "/listen", "/listen-word", "/wrapped", "/note-review"];
  assert.ok(existsSync(join(root, "api", "[...path].js")), "missing the single catch-all function");
  for (const source of required) {
    const rewrite = rewrites.find((row) => row.source === source);
    assert.ok(rewrite, `missing rewrite for ${source}`);
    assert.match(rewrite.destination, /^\/api\//, `bad destination for ${source}`);
  }
});

test("no route is rewritten twice", () => {
  const seen = new Map();
  for (const rewrite of rewrites) {
    assert.equal(seen.has(rewrite.source), false, `duplicate rewrite: ${rewrite.source}`);
    seen.set(rewrite.source, rewrite.destination);
  }
});

test("the ordinary note route reserves claim tags", () => {
  const source = readFileSync(join(root, "lib", "gateway.mjs"), "utf8");
  assert.match(source, /isReservedClaimTag\(tag\)/);
  assert.match(source, /isReservedClaimTag\(String\(existing\[0\]\.tag/);
});

test("assignment progress matches current and legacy reading unit keys", () => {
  assert.equal(unitMatchesAssignment("poem-william-carlos-williams-the-red-wheelbarrow::1::The Red Wheelbarrow", "poem-william-carlos-williams-the-red-wheelbarrow", "The Red Wheelbarrow"), true);
  assert.equal(unitMatchesAssignment("poem-william-carlos-williams-the-red-wheelbarrow::The Red Wheelbarrow", "poem-william-carlos-williams-the-red-wheelbarrow", "The Red Wheelbarrow"), true);
  assert.equal(unitMatchesAssignment("poem-william-carlos-williams-the-red-wheelbarrow::1::Paterson", "poem-william-carlos-williams-the-red-wheelbarrow", "The Red Wheelbarrow"), false);
  assert.equal(unitMatchesAssignment("another-book::1::The Red Wheelbarrow", "poem-william-carlos-williams-the-red-wheelbarrow", "The Red Wheelbarrow"), false);
});

test("assignment matching uses the stored unit key to distinguish duplicate titles", () => {
  assert.equal(unitMatchesAssignment("goblin-market::2", "goblin-market", "SONG", "goblin-market::2"), true);
  assert.equal(unitMatchesAssignment("goblin-market::1::SONG", "goblin-market", "SONG", "goblin-market::2"), false);
  assert.equal(unitMatchesAssignment("goblin-market::2::SONG", "goblin-market", "SONG", "goblin-market::2"), true);
  assert.equal(unitMatchesAssignment("goblin-market::SONG", "goblin-market", "SONG", "goblin-market::2"), true);
});

test("release and club board aliases reach a real handler", () => {
  const gateway = readFileSync(join(root, "lib", "gateway.mjs"), "utf8");
  assert.match(gateway, /url\.pathname === "\/club-board" \|\| url\.pathname === "\/clubs\/board"/);
  assert.match(gateway, /url\.pathname === "\/console\/release" \|\| url\.pathname === "\/console-release"\) && req\.method === "GET"/);
  assert.match(gateway, /url\.pathname === "\/console\/release" \|\| url\.pathname === "\/console-release"\) && req\.method === "POST"/);
  for (const row of rewrites) assert.doesNotMatch(row.destination, /^\/api\/[^/]+\/.+/, `nested API destination bypasses the single catch-all function: ${row.source}`);
});
