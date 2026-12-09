import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const migration = readFileSync(
  path.resolve(import.meta.dirname, "../scripts/migrations/2026-12-09-controlled-tags.sql"),
  "utf8",
);

const requiredTags = [
  "observation",
  "reply",
  "discourse_prompt",
  "board_answer",
  "board_comment",
  "Interpretation",
  "Character",
  "Narration",
  "Setting",
  "Structure",
  "Imagery",
  "Style",
  "Theme",
  "Conflict",
  "Pacing",
  "image",
  "speech",
  "line",
  "power",
  "subtext",
  "sound",
  "diction",
  "Dialogue",
  "action",
  "banner_choice",
];

test("controlled tag migration covers application tag literals", () => {
  for (const tag of requiredTags) assert.ok(migration.includes(`'${tag}'`), `missing ${tag}`);
  for (const prefix of ["claim:", "challenge:", "claim-verdict:", "checkpoint:", "checkpoint-judgment:", "gloss-debate:"]) {
    assert.ok(migration.includes(`like '${prefix}%'`), `missing prefix ${prefix}`);
  }
});
