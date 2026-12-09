import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const readerDir = path.join(root, "reader");
const files = readdirSync(readerDir)
  .filter((name) => name.endsWith(".js"))
  .map((name) => path.join(readerDir, name));

for (const file of files) {
  test(`reader script parses: ${path.basename(file)}`, () => {
    assert.doesNotThrow(() => execFileSync(process.execPath, ["--check", file], { stdio: "pipe" }));
  });
}
