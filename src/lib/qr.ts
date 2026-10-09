import QRCode from "qrcode";

// A join link, as a scannable square.
//
// The invitation has always been a link somebody has to hand over, and the handover is the hard
// part: copy it, switch apps, paste it, hope it survives the chat's link preview. A code on the
// screen skips all of it — one phone held up, one scan, and the person is in. Generated here on
// the server, so the page needs no script for it and the link never reaches a browser's console
// by any route but the page itself.

/**
 * A string as an inline SVG QR code, ready to drop into a page.
 *
 * Sized for a phone camera at arm's length: about 176 units square with a one-unit quiet zone,
 * which is the margin a scanner needs and no more.
 */
export async function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, {
    type: "svg",
    margin: 1,
    width: 176,
    errorCorrectionLevel: "M",
  });
}
