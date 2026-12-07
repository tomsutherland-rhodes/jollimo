// Build the standalone "Araby" reading surface.
//
// One continuous page. The certified JSON is the authority. The build normalises
// all 37 units with the room's canonical hash recipe, refuses to write anything
// if the aggregate hash, unit count or word count is wrong, then runs the
// branding gate over the page and stylesheet.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const CONTENT = resolve(ROOT, "content", "araby");
const OUT = process.env.ARABY_OUT || null;
const EXPECTED = "1dc1dc81c97cfeadf215537f7a51f8002bb985824007c9424ae3b09075e42327";
const EXPECTED_UNITS = 37;
const EXPECTED_WORDS = 2329;
const SEP = "\n\n<<<UNIT>>>\n\n";

const TYPOGRAPHY = {
  "\u2018": "'", "\u2019": "'", "\u201a": "'", "\u201b": "'",
  "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u201f": '"',
  "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-",
  "\u2014": "-", "\u2015": "-", "\u2212": "-", "\u2026": "...",
  "\u00a0": " ", "\u2007": " ", "\u202f": " ", "\u2009": " ",
  "\u200b": "", "\u200c": "", "\u200d": "", "\ufeff": "",
  "\u2032": "'", "\u2033": '"',
};

const normalize = (value) => {
  let text = String(value || "").normalize("NFC");
  for (const [from, to] of Object.entries(TYPOGRAPHY)) text = text.split(from).join(to);
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split(/\s+/).filter(Boolean).join(" ");
};

const sha = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const escapeHtml = (value) => String(value).replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char]));
const emphasis = (value) => escapeHtml(value).replace(/_([^_]+)_/g, "<em>$1</em>");

const cert = JSON.parse(readFileSync(resolve(CONTENT, "joyce-araby-1914.certified.json"), "utf8"));
const units = cert.units.map((unit) => ({ name: unit.name, text: unit.text }));
const normalized = units.map((unit) => normalize(unit.text));
const words = normalized.reduce((total, text) => total + text.split(" ").filter(Boolean).length, 0);
const canonical = normalized.join(SEP);
const canonicalHash = sha(canonical);
const unitHashes = normalized.map((text) => sha(text));

if (units.length !== EXPECTED_UNITS) throw new Error(`Araby unit count ${units.length}, expected ${EXPECTED_UNITS}`);
if (words !== EXPECTED_WORDS) throw new Error(`Araby word count ${words}, expected ${EXPECTED_WORDS}`);
if (canonicalHash !== EXPECTED) throw new Error(`Araby hash ${canonicalHash}, expected ${EXPECTED}`);
if (normalized.some((text) => !text)) throw new Error("Araby contains an empty unit");
console.log(`Araby re-hash OK: ${units.length} units, ${words} words, ${canonicalHash}`);
console.log(`Unit hashes checked: ${unitHashes.length}`);

const edition = `James Joyce (1882–1941) · "Araby" · published 1914, <em>Dubliners</em> · public domain in both jurisdictions (United States: pre-1929 publication; China: author died 1941, fifty years elapsed 1991). Text: Project Gutenberg #2814 via the aleph mirror, retrieved 7 December 2026. Canonical sha256 ${EXPECTED}.`;

const layerOne = [
  "Three words for the street as the story opens; three words for the bazaar as it ends; one sentence on the difference.",
  "In one sentence: what does the boy want? In one sentence: what does the adult narrator think the boy wanted?",
  "Why does the story give its first paragraph to a dead priest and a garden? Answer in one sentence.",
  "Almost nobody calls this a love story, though it is about a boy in love. In one sentence, say why.",
];

const layerTwo = {
  p02: [
    "What does the description of the street make the boy's imagination do? Quote two words that do the work.",
  ],
  p09: [
    "Find one place where the adult's judgement interrupts the boy's experience. Quote it, with a paragraph number.",
    "What is Mangan's sister associated with, and what does that association cost the boy? Quote.",
  ],
  p30: [
    "Two details that show the bazaar is not what the boy imagined, and the words that make them so.",
  ],
  p36: [
    "\u201cI saw myself as a creature driven and derided by vanity.\u201d Whose vanity is being judged, and which earlier detail supports your answer?",
  ],
  p37: [
    "What does the ending gain from being the adult's voice rather than the boy's? One claim, one quotation.",
  ],
};

const promptBlock = (name, number) => {
  const prompts = layerTwo[name] || [];
  if (!prompts.length) return "";
  return `<section class="prompts" aria-label="Questions after paragraph ${number}">
<p class="eyebrow">After paragraph ${number}</p>
<h2>Close reading</h2>
<ol>${prompts.map((prompt) => `<li>${escapeHtml(prompt)}</li>`).join("")}</ol>
</section>`;
};

const story = units.map((unit, index) => {
  const number = String(index + 1).padStart(2, "0");
  const firstRead = nameIsLast(unit.name);
  return `<div class="reading-block" id="${unit.name}">
<p class="story-paragraph"><span class="para-number" aria-hidden="true">${number}</span>${emphasis(unit.text)}</p>
${promptBlock(unit.name, index + 1)}
${firstRead ? `<section class="prompts after-story" aria-label="Questions after the story">
<p class="eyebrow">After the last paragraph</p>
<h2>First read</h2>
<ol>${layerOne.map((prompt) => `<li>${escapeHtml(prompt)}</li>`).join("")}</ol>
</section>` : ""}
</div>`;
}).join("\n");

function nameIsLast(name) {
  return name === units[units.length - 1].name;
}

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Araby — James Joyce</title>
<meta name="description" content="James Joyce, Araby. Dubliners, 1914. Public domain.">
<link rel="stylesheet" href="/araby/araby.css">
</head>
<body>
<a class="skip" href="#story">Skip to the story</a>
<main class="surface">
<header class="surface-head">
<p class="eyebrow">James Joyce</p>
<h1>Araby</h1>
<p class="byline"><em>Dubliners</em> · 1914</p>
</header>
<article class="story" id="story">
${story}
</article>
<footer class="edition"><p>${edition}</p></footer>
</main>
</body>
</html>
`;

const css = `:root {
  color-scheme: light;
  --paper: #f4efe4;
  --ink: #211b16;
  --muted: #6b6257;
  --rule: #cfc4b2;
  --accent: #7a4a2c;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: Georgia, "Times New Roman", serif;
  font-size: 18px;
  line-height: 1.7;
}
.skip { position: absolute; left: 12px; top: -60px; padding: 10px 12px; background: var(--ink); color: var(--paper); z-index: 2; }
.skip:focus { top: 12px; }
.surface { width: min(100% - 36px, 720px); margin: 0 auto; padding: 56px 0 44px; }
.surface-head { border-bottom: 1px solid var(--rule); padding-bottom: 18px; margin-bottom: 34px; }
h1 { margin: 0; font-size: clamp(2.8rem, 10vw, 4.6rem); font-weight: 400; letter-spacing: -.045em; line-height: .95; }
.eyebrow { margin: 0 0 6px; color: var(--accent); font: 700 .67rem/1.4 ui-sans-serif, system-ui, sans-serif; letter-spacing: .15em; text-transform: uppercase; }
.byline { margin: 6px 0 0; color: var(--muted); font: 600 .7rem/1.4 ui-sans-serif, system-ui, sans-serif; letter-spacing: .13em; text-transform: uppercase; }
.story-paragraph {
  position: relative;
  margin: 0 0 1.35em;
  padding-left: 2.25rem;
  font-size: clamp(1.16rem, 2.8vw, 1.3rem);
  line-height: 1.78;
}
.story-paragraph em { font-style: italic; }
.para-number {
  position: absolute;
  left: 0;
  top: .38em;
  color: var(--accent);
  font: 700 .62rem/1 ui-sans-serif, system-ui, sans-serif;
  letter-spacing: .06em;
  opacity: .72;
}
.prompts {
  margin: 2.1rem 0 2.5rem 2.25rem;
  padding: 1.1rem 1.25rem 1.2rem;
  border-left: 2px solid var(--accent);
  background: color-mix(in srgb, var(--accent) 5%, transparent);
}
.prompts h2 { margin: 0 0 9px; font-size: 1.18rem; font-weight: 400; letter-spacing: -.01em; }
.prompts ol { margin: 0; padding-left: 1.25rem; }
.prompts li { margin: 0 0 10px; }
.prompts li:last-child { margin-bottom: 0; }
.after-story { margin-top: 3rem; border-left-color: var(--ink); background: color-mix(in srgb, var(--ink) 4%, transparent); }
.edition { margin-top: 3.2rem; padding-top: 16px; border-top: 1px solid var(--rule); color: var(--muted); font: 400 .69rem/1.55 ui-sans-serif, system-ui, sans-serif; }
.edition p { margin: 0; }
@media (max-width: 620px) {
  body { font-size: 17px; }
  .surface { width: min(100% - 28px, 720px); padding-top: 34px; }
  .story-paragraph { padding-left: 1.7rem; }
  .para-number { font-size: .56rem; }
  .prompts { margin-left: 1.7rem; padding: .95rem 1rem; }
}
@media print {
  body { background: #fff; color: #000; font-size: 11pt; }
  .skip { display: none; }
  .surface { width: 100%; padding: 0; }
  .edition { border-top: 0; margin-top: 24px; }
  .prompts { break-inside: avoid; }
}
`;

const branding = JSON.parse(readFileSync(resolve(CONTENT, "branding-block.json"), "utf8"));
const prohibited = [...(branding.prohibited_in_shipped_artefacts || []), "Jollimo"];
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patterns = prohibited.map((string) => ({ string, regex: new RegExp(`\\b${escapeRegExp(string)}\\b`, "i") }));

let brandingHits = 0;
for (const { string, regex } of patterns) {
  if (regex.test(page)) {
    brandingHits += 1;
    console.error(`BRANDING GATE: araby/index.html contains prohibited string "${string}"`);
  }
  if (regex.test(css)) {
    brandingHits += 1;
    console.error(`BRANDING GATE: araby.css contains prohibited string "${string}"`);
  }
}
if (brandingHits > 0) throw new Error(`branding gate failed with ${brandingHits} hit(s)`);
if (/<script\b|<form\b/i.test(page)) throw new Error("Araby surface must remain script-free and form-free");

if (!OUT) {
  console.log("Araby verified. Standalone output is retired; the reader is /book/araby/1/.");
  console.log("Set ARABY_OUT only when an explicit optional print/mirror copy is wanted.");
  process.exit(0);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
writeFileSync(resolve(OUT, "index.html"), page, "utf8");
writeFileSync(resolve(OUT, "araby.css"), css, "utf8");
console.log(`Araby written: one continuous page + araby.css -> ${OUT}`);
console.log("Branding gate: 0 hits; scripts: 0; forms: 0.");
