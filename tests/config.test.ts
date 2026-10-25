import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// CONFIGURATION THAT MUST PARSE OUTSIDE THIS REPOSITORY.
//
// Vercel reads vercel.json before it runs a build, and it refuses a file with a byte-order mark: "Couldn't
// parse JSON file". A local `next build` never looks at it, so a BOM written by an editor — or by PowerShell's
// `Set-Content -Encoding utf8`, which adds one — is invisible here and fatal there. It cost two deployments
// that never appeared, with no failing build to look at, and the only clue was the CLI saying it could not
// parse the file.
//
// So the bytes are checked, not the parsed result: JSON.parse() tolerates a BOM after it has been decoded,
// and the whole point is that Vercel does not.

const root = join(__dirname, "..");

function bytes(name: string): Buffer {
  return readFileSync(join(root, name));
}

describe("files that are read by something other than this build", () => {
  it("vercel.json has no byte-order mark, and parses", () => {
    const raw = bytes("vercel.json");
    // EF BB BF, the UTF-8 BOM. Written this way round so a failure names the bytes rather than the symptom.
    expect([...raw.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
    expect(raw[0]).toBe("{".charCodeAt(0));
    expect(() => JSON.parse(raw.toString("utf8"))).not.toThrow();
  });

  it("package.json has no byte-order mark, and parses", () => {
    const raw = bytes("package.json");
    expect([...raw.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
    expect(() => JSON.parse(raw.toString("utf8"))).not.toThrow();
  });
});
