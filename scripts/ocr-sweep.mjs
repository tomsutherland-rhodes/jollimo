import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOGUE } from "../lib/catalogue.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const quickIndex = args.indexOf("--quick");
const quickLimit = quickIndex >= 0 ? Number(args[quickIndex + 1] || 0) : 0;
const sourcePath = path.join(ROOT, "rebuild-src", "src", "data", "books.json");
const builtRoot = path.join(ROOT, "rebuild-src", "dist");
const installedRoot = path.join(ROOT, "book");
const searchPath = path.join(ROOT, "search-index.json");
const reportDir = path.join(ROOT, "reports");

const readJson = (file, fallback) => {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
};
const read = (file) => { try { return fs.readFileSync(file, "utf8"); } catch { return null; } };
const decode = (text) => String(text || "")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const stripTags = (html) => decode(String(html || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " "));
const tokensOf = (htmlOrText) => stripTags(htmlOrText).split(/\s+/).filter(Boolean);
const bodyOf = (html) => {
  if (!html) return null;
  const marker = html.indexOf('class="reading-body"');
  if (marker < 0) return null;
  const start = html.lastIndexOf("<", marker);
  const end = html.indexOf("</article>", start);
  return html.slice(start, end < 0 ? undefined : end);
};
const firstDifference = (a, b) => {
  if (a.length !== b.length) return { index: Math.min(a.length, b.length), a: a[a.length - 1] || "", b: b[b.length - 1] || "" };
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return { index: i, a: a[i], b: b[i] };
  return null;
};
const escape = (value) => String(value ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));

const sourceBooks = readJson(sourcePath, []);
const sourceBySlug = new Map(sourceBooks.map((book) => [book.slug, book]));
const searchIndex = readJson(searchPath, []);
const searchByHref = new Map(searchIndex.filter((row) => row?.href).map((row) => [row.href, row]));

const AD_SIGNALS = [
  /price\s+(?:[£$€]|\d)/i,
  /author\s+of\b/i,
  /booksellers?/i,
  /printed\s+(?:by|for)\b/i,
  /(?:bristol|london|new\s+york|edinburgh)[^\n]{0,90}(?:limited|company|publishers?|street)/i,
  /(?:other|new)\s+books\s+by\b/i,
];
const TOC_SIGNAL = /(?:\.\s*){2,}\d+/g;
const OCR_SUSPICIOUS = /[\uFFFD\uFFFC]|[\^\\]|\b[A-Za-z]{1,3}[A-Z][a-z]+\b|\b(?:Httle|JNooH|Bi\^isToL|ino)\b/;
const wordCountDrift = (declared, actual) => Math.abs(Number(declared) - actual) > Math.max(5, Math.ceil(Math.max(Number(declared) || 0, actual) * 0.01));

function frontMatterSignals(text) {
  const sample = String(text || "").slice(0, 2400);
  const hits = AD_SIGNALS.filter((pattern) => pattern.test(sample)).length;
  const toc = (sample.match(TOC_SIGNAL) || []).length;
  return { hits, toc };
}

function ocrScore(tokens) {
  let suspicious = 0;
  for (const token of tokens) {
    if (OCR_SUSPICIOUS.test(token)) suspicious += 1;
  }
  return Math.round((suspicious * 1000) / Math.max(1, tokens.length));
}

const issues = [];
const addIssue = (severity, code, book, unit, detail, extra = {}) => {
  issues.push({
    severity,
    code,
    book: book.title,
    slug: book.slug,
    unit: unit ? String(unit.index || "") : "",
    unitTitle: unit?.title || "",
    href: unit ? `/book/${book.slug}/${unit.index}/` : `/book/${book.slug}/`,
    detail,
    ...extra,
  });
};

let checked = 0;
let cleanUnits = 0;
const books = quickLimit > 0 ? CATALOGUE.slice(0, quickLimit) : CATALOGUE;

for (const book of books) {
  const sourceBook = sourceBySlug.get(book.slug);
  if (!sourceBook) addIssue("error", "missing_source_book", book, null, "No entry in rebuild-src source books.json");
  const sourceUnits = new Map((sourceBook?.units || []).map((unit) => [String(unit.index), unit]));

  for (const unit of book.units || []) {
    checked += 1;
    const sourceUnit = sourceUnits.get(String(unit.index));
    const sourceBlocks = sourceUnit?.blocks || [];
    const sourceTokens = sourceBlocks.flatMap((block) => (block.lines || [block.text || ""]).join(" ").split(/\s+/)).filter(Boolean);
    const sourceText = sourceBlocks.map((block) => (block.lines || [block.text || ""]).join(" ")).join("\n\n");
    const installedFile = path.join(installedRoot, book.slug, String(unit.index), "index.html");
    const builtFile = path.join(builtRoot, "book", book.slug, String(unit.index), "index.html");
    const installedHtml = read(installedFile);
    const builtHtml = read(builtFile);
    const href = `/book/${book.slug}/${unit.index}/`;
    let unitIssues = 0;
    const issue = (...args) => { unitIssues += 1; addIssue(...args); };

    if (!sourceUnit) {
      issue("error", "missing_source_unit", book, unit, "No unit in rebuild-src source books.json");
    } else {
      if (sourceUnit.words && wordCountDrift(sourceUnit.words, sourceTokens.length)) {
        issue("warning", "source_word_count", book, unit, `Source metadata says ${sourceUnit.words}, token count is ${sourceTokens.length}`);
      }
      const frontSource = frontMatterSignals(sourceText);
      if (frontSource.hits >= 2) issue("error", "front_matter_ad_source", book, unit, `${frontSource.hits} publisher/bookseller signal(s) in opening source blocks`);
      if (frontSource.toc >= 2) issue("warning", "front_matter_toc_source", book, unit, `${frontSource.toc} dotted contents/page-reference patterns in opening text`);
    }

    if (!installedHtml) {
      issue("error", "missing_installed_page", book, unit, "No generated page at book/<slug>/<unit>/index.html");
    } else {
      const body = bodyOf(installedHtml);
      const installedTokens = body ? tokensOf(body) : [];
      if (!body) issue("error", "missing_reading_body", book, unit, "Page has no reading-body");
      if (sourceUnit) {
        const diff = firstDifference(sourceTokens, installedTokens);
        if (diff) issue("error", "source_installed_mismatch", book, unit, `First word difference at ${diff.index}: source=${JSON.stringify(diff.a)} installed=${JSON.stringify(diff.b)}`, diff);
      }
      const firstParagraphs = [...String(installedHtml).matchAll(/<p class="paragraph"[^>]*>([\s\S]*?)<\/p>/g)].slice(0, 12).map((m) => stripTags(m[1])).join("\n\n");
      const frontInstalled = frontMatterSignals(firstParagraphs);
      if (frontInstalled.hits >= 2) issue("error", "front_matter_ad_installed", book, unit, `${frontInstalled.hits} publisher/bookseller signal(s) in the opening paragraphs`);
      if (frontInstalled.toc >= 2) issue("warning", "front_matter_toc_installed", book, unit, `${frontInstalled.toc} dotted contents/page-reference patterns in the opening paragraphs`);
      const score = ocrScore(installedTokens);
      if (score >= 12) issue("warning", "ocr_suspicion", book, unit, `OCR suspicion score ${score} per 1,000 words`);
      const meta = /<p class="reader-meta"[^>]*>([\s\S]*?)<\/p>/.exec(installedHtml)?.[1] || "";
      const metaWords = /([\d,]+)\s+words/.exec(meta)?.[1];
      if (metaWords && wordCountDrift(String(metaWords).replace(/,/g, ""), installedTokens.length)) {
        issue("warning", "installed_word_count", book, unit, `Page metadata says ${metaWords} words; reading body has ${installedTokens.length}`);
      }
      if (Number(unit.words) && wordCountDrift(unit.words, installedTokens.length)) {
        issue("warning", "catalogue_word_count", book, unit, `Catalogue says ${unit.words} words; reading body has ${installedTokens.length}`);
      }
      const searchRow = searchByHref.get(href);
      if (!searchRow) {
        issue("error", "missing_search_entry", book, unit, "No search-index entry");
      } else {
        const searchFront = frontMatterSignals(searchRow.text || "");
        if (searchFront.hits >= 2) issue("error", "front_matter_ad_search", book, unit, `${searchFront.hits} publisher/bookseller signal(s) in the search-index text`);
        if (sourceTokens.length) {
          const searchTokens = tokensOf(searchRow.text || "");
          const diff = firstDifference(sourceTokens.slice(0, 40), searchTokens.slice(0, 40));
          if (diff) issue("warning", "search_start_mismatch", book, unit, `Search index starts differently at token ${diff.index}: source=${JSON.stringify(diff.a)} index=${JSON.stringify(diff.b)}`);
        }
      }
    }

    if (builtRoot && fs.existsSync(builtRoot)) {
      if (!builtHtml) issue("error", "missing_built_page", book, unit, "No page in rebuild-src/dist/book");
      else if (installedHtml) {
        const builtTokens = tokensOf(bodyOf(builtHtml) || "");
        const installedTokens = tokensOf(bodyOf(installedHtml) || "");
        const diff = firstDifference(builtTokens, installedTokens);
        if (diff) issue("warning", "built_installed_mismatch", book, unit, `Built and installed pages differ at word ${diff.index}: built=${JSON.stringify(diff.a)} installed=${JSON.stringify(diff.b)}`);
      }
    }

    if (unitIssues === 0) cleanUnits += 1;
  }
}

const fatal = [];
if (!sourceBooks.length) fatal.push("rebuild-src/src/data/books.json is missing or unreadable");
if (!searchIndex.length) fatal.push("search-index.json is missing or unreadable");
if (fatal.length) {
  for (const message of fatal) console.error("FATAL " + message);
  process.exit(2);
}

const bySeverity = { error: 0, warning: 0, info: 0 };
const byCode = {};
for (const item of issues) {
  bySeverity[item.severity] = (bySeverity[item.severity] || 0) + 1;
  byCode[item.code] = (byCode[item.code] || 0) + 1;
}
const report = {
  generatedAt: new Date().toISOString(),
  scope: { books: books.length, units: checked, source: sourcePath, built: builtRoot, installed: installedRoot, search: searchPath },
  summary: { checked, cleanUnits, flaggedUnits: checked - cleanUnits, severity: bySeverity, codes: byCode },
  issues,
};

fs.mkdirSync(reportDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const jsonFile = path.join(reportDir, `ocr-sweep-${stamp}.json`);
fs.writeFileSync(jsonFile, JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(reportDir, "ocr-sweep-latest.json"), JSON.stringify(report, null, 2));

const lines = [];
lines.push("# Jollimo OCR sweep", "", `Generated: ${report.generatedAt}`);
lines.push(`Scope: ${checked} units across ${books.length} books.`, "");
lines.push("| Result | Count |", "|---|---|");
lines.push(`| clean units | ${cleanUnits} |`);
lines.push(`| errors | ${bySeverity.error || 0} |`);
lines.push(`| warnings | ${bySeverity.warning || 0} |`);
lines.push("", "## Error codes", "");
for (const [code, count] of Object.entries(byCode).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])) {
  lines.push(`- **${code}** — ${count}`);
}
const topErrors = issues.filter((item) => item.severity === "error").slice(0, 80);
if (topErrors.length) {
  lines.push("", "## Error review queue", "", "| Book | Unit | Code | Detail |", "|---|---|---|---|");
  for (const item of topErrors) lines.push(`| [${escape(item.book)}](https://jollimo.com${item.href}) | ${escape(item.unitTitle || item.unit)} | ${item.code} | ${escape(item.detail)} |`);
}
const topWarnings = issues.filter((item) => item.severity === "warning").slice(0, 80);
if (topWarnings.length) {
  lines.push("", "## Warning review queue", "", "| Book | Unit | Code | Detail |", "|---|---|---|---|");
  for (const item of topWarnings) lines.push(`| [${escape(item.book)}](https://jollimo.com${item.href}) | ${escape(item.unitTitle || item.unit)} | ${item.code} | ${escape(item.detail)} |`);
}
fs.writeFileSync(path.join(reportDir, "ocr-sweep-latest.md"), lines.join("\n") + "\n");

console.log(JSON.stringify({ generatedAt: report.generatedAt, books: books.length, units: checked, cleanUnits, flaggedUnits: checked - cleanUnits, errors: bySeverity.error || 0, warnings: bySeverity.warning || 0, codes: byCode, report: jsonFile, markdown: path.join(reportDir, "ocr-sweep-latest.md") }, null, 2));
if (bySeverity.error) process.exitCode = 0;
