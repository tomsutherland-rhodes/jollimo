import { describe, expect, it } from "vitest";
import { qrSvg } from "@/lib/qr";

// The square code.
//
// The invitation has always been a link somebody has to hand over, and the handover is the hard
// part. The code is generated on the server from the link, so the page needs no script for it —
// and these are the promises the People page makes on its behalf.

describe("the square code", () => {
  it("draws a link as an svg", async () => {
    const svg = await qrSvg("https://jollimo.example/join?token_hash=abc");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("</svg>");
    // Something is encoded in it — a QR of a real string is paths, not a blank square.
    expect(svg).toContain("<path");
  });

  it("is a fixed, sensible size for a phone camera", async () => {
    const svg = await qrSvg("https://jollimo.example/join");
    expect(svg).toContain('width="176"');
    expect(svg).toContain('height="176"');
  });

  it("refuses to draw nothing, rather than drawing a code of nothing", async () => {
    await expect(qrSvg("")).rejects.toBeTruthy();
  });
});
