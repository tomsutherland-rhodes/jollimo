// Build the standalone "Araby" reading surface.
//
// The certified JSON is the authority. The build normalises each of the 37
// units with the room's canonical hash recipe, refuses to write anything if the
// aggregate hash, unit count or word count is wrong, then runs the branding gate
// over every generated page and the stylesheet.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const CONTENT = resolve(ROOT, "content", "araby");
const OUT = process.env.ARABY_OUT || resolve(ROOT, "..", "araby");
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

const pageShell = ({ title, body }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="/araby/araby.css">
</head>
<body>
<a class="skip" href="#main">Skip to the text</a>
<main id="main" class="surface">
${body}
<footer class="edition"><p>${edition}</p></footer>
</main>
</body>
</html>
`;

const unitPage = (index) => {
  const unit = units[index];
  const previous = index > 0 ? `/araby/p${String(index).padStart(2, "0")}/` : null;
  const next = index < units.length - 1 ? `/araby/p${String(index + 2).padStart(2, "0")}/` : null;
  const prompts = layerTwo[unit.name] || [];
  const promptBlock = prompts.length
    ? `<section class="prompts" aria-label="Questions after this paragraph">
<p class="eyebrow">After paragraph ${index + 1}</p>
<h2>Close reading</h2>
<ol>${prompts.map((prompt) => `<li>${escapeHtml(prompt)}</li>`).join("")}</ol>
</section>`
    : "";
  const firstRead = unit.name === "p37"
    ? `<section class="prompts after-story" aria-label="Questions after the story">
<p class="eyebrow">After the last paragraph</p>
<h2>First read</h2>
<ol>${layerOne.map((prompt) => `<li>${escapeHtml(prompt)}</li>`).join("")}</ol>
</section>`
    : "";
  return pageShell({
    title: `Paragraph ${String(index + 1).padStart(2, "0")} — Araby — James Joyce`,
    body: `<header class="surface-head">
<a class="wordmark" href="/araby/">Araby</a>
<p class="byline">James Joyce · 1914</p>
</header>
<article class="story">
<p class="para-label">Paragraph ${String(index + 1).padStart(2, "0")} of ${units.length}</p>
<p>${emphasis(unit.text)}</p>
</article>
${promptBlock}
${firstRead}
<nav class="page-nav" aria-label="Reading navigation">
${previous ? `<a href="${previous}" rel="prev">Previous</a>` : `<span></span>`}
<a href="/araby/">Contents</a>
${next ? `<a href="${next}" rel="next">Next</a>` : `<span></span>`}
</nav>`,
  });
};

const contents = () => pageShell({
  title: "Araby — James Joyce",
  body: `<header class="surface-head">
<p class="eyebrow">James Joyce</p>
<h1>Araby</h1>
<p class="byline"><em>Dubliners</em> · 1914</p>
</header>
<p class="intro">A story in thirty-seven paragraphs.</p>
<ol class="toc">
${units.map((unit, index) => `<li><a href="/araby/p${String(index + 1).padStart(2, "0")}/"><span>${String(index + 1).padStart(2, "0")}</span> Paragraph ${String(index + 1).padStart(2, "0")}</a></li>`).join("\n")}
</ol>`,
});

const css = `:root {
  color-scheme: light;
  --paper: #f4efe4;
  --sheet: #fffdf8;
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
.surface-head { border-bottom: 1px solid var(--rule); padding-bottom: 18px; margin-bottom: 30px; }
.wordmark { display: inline-block; color: var(--ink); text-decoration: none; font-size: 1.15rem; letter-spacing: .04em; }
.wordmark:hover { color: var(--accent); }
.byline { margin: 6px 0 0; color: var(--muted); font: 600 .7rem/1.4 ui-sans-serif, system-ui, sans-serif; letter-spacing: .13em; text-transform: uppercase; }
.eyebrow { margin: 0 0 6px; color: var(--accent); font: 700 .67rem/1.4 ui-sans-serif, system-ui, sans-serif; letter-spacing: .15em; text-transform: uppercase; }
h1 { margin: 0; font-size: clamp(2.8rem, 10vw, 4.6rem); font-weight: 400; letter-spacing: -.045em; line-height: .95; }
.intro { max-width: 30rem; margin: 0 0 26px; color: var(--muted); font-style: italic; }
.para-label { margin: 0 0 16px; color: var(--accent); font: 700 .66rem/1.4 ui-sans-serif, system-ui, sans-serif; letter-spacing: .14em; text-transform: uppercase; }
.story p:last-child { margin: 0; }
.story { margin: 0 0 34px; }
.story p { margin: 0; font-size: clamp(1.16rem, 2.8vw, 1.32rem); line-height: 1.78; }
.story em { font-style: italic; }
.prompts { margin: 38px 0 0; padding: 22px 0 0; border-top: 1px solid var(--rule); }
.prompts h2 { margin: 0 0 12px; font-size: 1.25rem; font-weight: 400; letter-spacing: -.01em; }
.prompts ol { margin: 0; padding-left: 1.3rem; }
.prompts li { margin: 0 0 14px; padding-left: .25rem; }
.prompts li:last-child { margin-bottom: 0; }
.after-story { margin-top: 46px; padding-top: 24px; border-top: 3px double var(--rule); }
.toc { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--rule); }
.toc li { border-bottom: 1px solid var(--rule); }
.toc a { display: flex; align-items: baseline; gap: 18px; padding: 12px 2px; color: var(--ink); text-decoration: none; }
.toc a:hover { color: var(--accent); }
.toc span { color: var(--accent); font: 700 .72rem/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .08em; }
.page-nav { display: flex; justify-content: space-between; gap: 16px; margin-top: 40px; padding-top: 18px; border-top: 1px solid var(--rule); font: 650 .72rem/1.4 ui-sans-serif, system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
.page-nav a { color: var(--accent); text-decoration: none; }
.page-nav a:hover { text-decoration: underline; }
.edition { margin-top: 48px; padding-top: 16px; border-top: 1px solid var(--rule); color: var(--muted); font: 400 .69rem/1.55 ui-sans-serif, system-ui, sans-serif; }
.edition p { margin: 0; }
@media (max-width: 620px) {
  body { font-size: 17px; }
  .surface { width: min(100% - 28px, 720px); padding-top: 34px; }
  .page-nav { flex-wrap: wrap; }
}
@media print {
  body { background: #fff; color: #000; font-size: 11pt; }
  .skip, .page-nav { display: none; }
  .surface { width: 100%; padding: 0; }
  .edition { border-top: 0; margin-top: 24px; }
  .prompts { break-inside: avoid; }
}
`;

const branding = JSON.parse(readFileSync(resolve(CONTENT, "branding-block.json"), "utf8"));
const prohibited = [...(branding.prohibited_in_shipped_artefacts || []), "Jollimo"];
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patterns = prohibited.map((string) => ({ string, regex: new RegExp(`\\b${escapeRegExp(string)}\\b`, "i") }));

const pages = [{ file: "index.html", html: contents() }];
for (let index = 0; index < units.length; index += 1) {
  pages.push({ file: `p${String(index + 1).padStart(2, "0")}/index.html`, html: unitPage(index) });
}

let brandingHits = 0;
for (const { file, html } of pages) {
  for (const { string, regex } of patterns) {
    if (regex.test(html)) {
      brandingHits += 1;
      console.error(`BRANDING GATE: ${file} contains prohibited string "${string}"`);
    }
  }
}
for (const { string, regex } of patterns) {
  if (regex.test(css)) {
    brandingHits += 1;
    console.error(`BRANDING GATE: araby.css contains prohibited string "${string}"`);
  }
}
if (brandingHits > 0) throw new Error(`branding gate failed with ${brandingHits} hit(s)`);

for (const page of pages) {
  const target = resolve(OUT, page.file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, page.html, "utf8");
}
writeFileSync(resolve(OUT, "araby.css"), css, "utf8");
console.log(`Araby written: ${pages.length} pages + araby.css -> ${OUT}`);
console.log(`Branding gate: 0 hits across ${pages.length} pages and the stylesheet.`);
