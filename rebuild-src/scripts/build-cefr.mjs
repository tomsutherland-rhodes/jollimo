// Build the local C1/C2 lookup from the Octanove Vocabulary Profile.
// Source: https://github.com/openlanguageprofiles/olp-en-cefrj
// Licence: CC BY-SA 4.0 (Octanove Labs); see docs/cefr-attribution.md.
import { readFileSync, writeFileSync } from "node:fs";

const raw = readFileSync("src/data/cefr-octanove.csv", "utf8").replace(/^\uFEFF/, "");
const levels = {};
for (const line of raw.split(/\r?\n/).slice(1)) {
  const match = line.match(/^([^,]+),([^,]*),(C[12]),/);
  if (!match) continue;
  const word = match[1].trim().toLowerCase();
  const level = match[3];
  if (!/^[a-z][a-z'’-]*$/.test(word)) continue;
  for (const variant of word.split("/")) {
    const clean = variant.trim().replace(/[’]/g, "'");
    if (!/^[a-z][a-z'-]*$/.test(clean)) continue;
    if (!levels[clean] || level === "C2") levels[clean] = level;
  }
}
const words = Object.keys(levels).sort();
writeFileSync("src/data/cefr.json", JSON.stringify({ source: "Octanove Vocabulary Profile C1/C2 v1.0", licence: "CC BY-SA 4.0", words: levels }, null, 2), "utf8");
console.log(JSON.stringify({ words: words.length, c1: words.filter((word) => levels[word] === "C1").length, c2: words.filter((word) => levels[word] === "C2").length }));
