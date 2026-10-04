import { createHmac, timingSafeEqual } from "node:crypto";

// Resend signs its webhooks with Svix, which spreads the three values across three
// headers rather than packing them into the signature. Resend has also shipped these
// as webhook-* in places, so accept either spelling rather than 401 a live webhook.

const FIVE_MINUTES = 300;

/**
 * Checks a Svix style signature over "<id>.<timestamp>.<body>".
 * `headers` is anything with a get() method, so a Request can be passed straight in.
 */
export function verifySvixSignature(
  raw: string,
  headers: { get(name: string): string | null },
  secret: string,
  now = Math.floor(Date.now() / 1000),
): boolean {
  const id = headers.get("svix-id") ?? headers.get("webhook-id");
  const timestamp = headers.get("svix-timestamp") ?? headers.get("webhook-timestamp");
  const header = headers.get("svix-signature") ?? headers.get("webhook-signature");
  if (!id || !timestamp || !header) return false;

  // A correctly signed request is still replayable if the clock is never checked.
  const age = Math.abs(now - Number(timestamp));
  if (!Number.isFinite(age) || age > FIVE_MINUTES) return false;

  // The header holds only candidate signatures: "v1=<base64>,v1=<base64>". A secret
  // can be rotated, so a mismatch against the live secret may still match a previous
  // one. Take the first that verifies.
  const expected = createHmac("sha256", secret)
    .update(`${id}.${timestamp}.${raw}`)
    .digest("base64");
  const a = Buffer.from(expected);

  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i === -1) continue;
    if (part.slice(0, i).trim() !== "v1") continue;
    const b = Buffer.from(part.slice(i + 1).trim());
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}