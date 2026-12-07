import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const rewrites = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")).rewrites || [];

test("every claim route has an explicit API entrypoint", () => {
  const required = ["/claims", "/claim-element", "/claim-vote", "/claim-challenge", "/claim-settle", "/checkpoint-save", "/checkpoint-judgment", "/console/checkpoints", "/console/reports", "/board-answer", "/board-comment", "/board-vote"];
  for (const source of required) {
    const rewrite = rewrites.find((row) => row.source === source);
    assert.ok(rewrite, `missing rewrite for ${source}`);
    const destination = rewrite.destination.replace(/^\/api\//, "");
    assert.ok(
      existsSync(join(root, "api", `${destination}.js`)),
      `missing api/${destination}.js for ${source}`,
    );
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
