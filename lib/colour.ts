// COLOUR, FOR TELLING PLANS APART.
//
// A month grid is a scan: which of these is which? Six shades of brown cannot answer that, and a calendar of white chips
// answers it least of all. These helpers turn a plan's accent into a tint quiet enough for paper and distinct enough to
// sort eight plans at a glance.

/** "#4F5F32" + 0.16 → "rgba(79,95,50,0.16)". Falls back to the input when it is not a hex colour. */
export function tint(hex: string, alpha: number): string {
  const value = hex.trim();
  const match = /^#?([0-9a-f]{6})$/i.exec(value);
  if (!match) return `rgba(29, 59, 47, ${alpha})`;
  const int = parseInt(match[1], 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** How dark a colour is, 0 to 1 — enough to decide whether text on it should be cream or ink. */
export function luminance(hex: string): number {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return 0.2;
  const int = parseInt(match[1], 16);
  const channels = [(int >> 16) & 255, (int >> 8) & 255, int & 255].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function rgbaFrom(hex: string, alpha: number): string {
  return tint(hex, alpha);
}
