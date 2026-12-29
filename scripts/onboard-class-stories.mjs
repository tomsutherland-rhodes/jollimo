#!/usr/bin/env node
// Onboard the three HS3 English class-copy short stories into the Jollimo
// reader catalogue. Dry-run by default.
//
// Source pack: docs/class-stories-source.json (canonical story texts, hashes,
// class-copy docx hashes, extraction rules, publication dates and provenance).
//
// Modes:
//   node scripts/onboard-class-stories.mjs --apply           write corpus + books.json + catalogue + metadata + reports
//   node scripts/onboard-class-stories.mjs --verify          read-only full check (catalogue, corpus, books.json, generated reader pages)
//   node scripts/onboard-class-stories.mjs --verify-content  read-only check without generated reader pages
//   node scripts/onboard-class-stories.mjs                   dry-run / plan
//
// Set JOLLIMO_BOOKS to the Passage Reading corpus books folder and
// JOLLIMO_BACKUPS to the backup folder if they are not the machine-local
// siblings of this repository.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(ROOT, "docs", "class-stories-source.json");
const BOOKS_DIR = process.env.JOLLIMO_BOOKS || path.resolve(ROOT, "..", "..", "Passage Reading", "books");
const BACKUPS_DIR = process.env.JOLLIMO_BACKUPS || path.resolve(ROOT, "..", "..", "Passage Reading", ".backups");
const BOOKS_JSON = path.join(ROOT, "rebuild-src", "src", "data", "books.json");
const CAT_PATH = path.join(ROOT, "lib", "catalogue.mjs");
const META_PATH = path.join(ROOT, "lib", "catalogue-meta.mjs");
const REPORT_JSON = path.join(ROOT, "docs", "class-stories-onboarding.json");
const REPORT_MD = path.join(ROOT, "docs", "class-stories-onboarding.md");
const APPLY = process.argv.includes("--apply");
const VERIFY = process.argv.includes("--verify");
const VERIFY_CONTENT = process.argv.includes("--verify-content");
if ([APPLY, VERIFY, VERIFY_CONTENT].filter(Boolean).length > 1) throw new Error("Use only one of --apply, --verify or --verify-content.");

const { CATALOGUE } = await import(pathToFileURL(CAT_PATH).href);
const { AUTHOR_META, WORK_DATES } = await import(pathToFileURL(META_PATH).href);
const source = JSON.parse(fs.readFileSync(SOURCE, "utf8"));
const SCRIPT_FILE = fileURLToPath(import.meta.url);

const ALLOWED_BOXES = new Set(["england", "ireland", "scotland", "wales", "north-america", "africana", "oceana", "near-east", "far-east", "world"]);
const ALLOWED_CONFIDENCE = new Set(["verified", "probable"]);
const CJK = /[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/u;
const EXCLUDED_MARKERS = ["RDFZ Xishan School", "FIRST READ", "QUESTIONS", "This copy carries reading support", "Class copy"];
const norm = (value) => String(value || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
const slugify = (value) => String(value || "").normalize("NFKD").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const sha256 = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wordsOf = (text) => (String(text).trim().match(/\S+/g) || []).length;

function validateSourcePack() {
  const errors = [];
  if (!source.collection || !source.sourceFolder || !source.rights) errors.push("source pack is missing collection/sourceFolder/rights");
  if (!Array.isArray(source.works) || !source.works.length) errors.push("source pack has no works");
  if (!Array.isArray(source.authors) || !source.authors.length) errors.push("source pack has no authors");
  const authorsByName = new Map();
  for (const author of source.authors || []) {
    if (!author.name) errors.push("author without a name");
    if (!ALLOWED_BOXES.has(author.box)) errors.push(`${author.name}: bad atlas box ${author.box}`);
    if (!Number.isInteger(author.firstPublic)) errors.push(`${author.name}: bad firstPublic`);
    if (author.existing) {
      const current = AUTHOR_META[author.name];
      if (!current) errors.push(`${author.name}: existing author is missing from AUTHOR_META`);
      else if (current.box !== author.box) errors.push(`${author.name}: existing atlas box is ${current.box}, source pack says ${author.box}`);
    } else if (author.born != null && !Number.isInteger(author.born)) errors.push(`${author.name}: bad born year`);
    else if (author.died != null && !Number.isInteger(author.died)) errors.push(`${author.name}: bad died year`);
    if (!author.existing && (!author.source || !ALLOWED_CONFIDENCE.has(author.confidence))) errors.push(`${author.name}: incomplete new-author metadata`);
    authorsByName.set(author.name, author);
  }

  const slugs = new Set();
  const titleAuthors = new Set();
  const worksByAuthor = new Map();
  for (const work of source.works || []) {
    const label = work.slug || work.title || "(unnamed work)";
    if (work.kind !== "new") errors.push(`${label}: expected kind "new"`);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(work.slug || "")) errors.push(`${label}: bad slug`);
    if (slugs.has(work.slug)) errors.push(`${label}: duplicate source slug`);
    slugs.add(work.slug);
    const titleAuthor = `${norm(work.title)}::${norm(work.author)}`;
    if (titleAuthors.has(titleAuthor)) errors.push(`${label}: duplicate source title/author`);
    titleAuthors.add(titleAuthor);
    if (!authorsByName.has(work.author)) errors.push(`${label}: no author record`);
    if (work.genre !== "prose") errors.push(`${label}: expected prose`);
    if (!Number.isInteger(work.year)) errors.push(`${label}: bad year`);
    if (!work.sourceType || !work.sourceTitle || !work.sourceUrl || !work.edition || !work.sourceLine) errors.push(`${label}: incomplete provenance`);
    if (!/\.docx$/i.test(work.sourceFile || "")) errors.push(`${label}: sourceFile is not a docx`);
    if (!/^[0-9a-f]{64}$/.test(work.sourceDocxSha256 || "")) errors.push(`${label}: bad source docx hash`);
    if (!Number.isInteger(work.sourceDocxBytes) || work.sourceDocxBytes <= 0) errors.push(`${label}: bad source docx size`);
    if (!work.sourceExtraction || !work.retrieved) errors.push(`${label}: missing extraction/retrieval metadata`);
    if (!work.rights || !/public domain/i.test(work.rights)) errors.push(`${label}: missing public-domain rights`);
    if (!work.dateCheckedAt || !Array.isArray(work.dateSources) || !work.dateSources.length) errors.push(`${label}: missing date sources`);
    if (!ALLOWED_CONFIDENCE.has(work.dateConfidence)) errors.push(`${label}: bad date confidence`);

    const text = String(work.text || "");
    if (!text || text !== text.trim()) errors.push(`${label}: text is empty or has outer whitespace`);
    if (text.includes("\r")) errors.push(`${label}: text contains CR characters`);
    if (CJK.test(text)) errors.push(`${label}: text still contains CJK gloss characters`);
    for (const marker of EXCLUDED_MARKERS) if (text.includes(marker)) errors.push(`${label}: text contains excluded class-copy marker "${marker}"`);
    if (!Array.isArray(work.blocks) || !work.blocks.length) {
      errors.push(`${label}: no blocks`);
    } else {
      for (const block of work.blocks) {
        if (block.kind !== "paragraph" || !Array.isArray(block.lines) || !block.lines.length) errors.push(`${label}: bad block`);
      }
      if (work.blocks.map((block) => block.lines.join("\n")).join("\n\n") !== text) errors.push(`${label}: blocks do not reproduce the text`);
      if (work.blocks.length !== work.paragraphs) errors.push(`${label}: paragraph count mismatch`);
    }
    if (wordsOf(text) !== work.words) errors.push(`${label}: word count mismatch`);
    if (text.split("\n").filter((line) => line.trim()).length !== work.lines) errors.push(`${label}: line count mismatch`);
    if (Buffer.byteLength(text, "utf8") !== work.bytes) errors.push(`${label}: byte count mismatch`);
    if (sha256(text) !== work.sha256) errors.push(`${label}: sha256 mismatch`);

    const existing = CATALOGUE.find((book) => book.slug === work.slug);
    const duplicate = CATALOGUE.find((book) => book.slug !== work.slug && norm(book.title) === norm(work.title) && norm(book.author) === norm(work.author));
    if (duplicate) errors.push(`${label}: title/author already in catalogue under ${duplicate.slug}`);
    if (existing && (existing.title !== work.title || existing.author !== work.author)) errors.push(`${label}: slug already used by a different work`);
    if (!worksByAuthor.has(work.author)) worksByAuthor.set(work.author, []);
    worksByAuthor.get(work.author).push(work);
  }
  for (const author of source.authors || []) {
    const list = worksByAuthor.get(author.name) || [];
    if (!list.length) errors.push(`${author.name}: author has no works in the source pack`);
    if (author.firstPublic !== Math.min(...list.map((work) => work.year))) errors.push(`${author.name}: firstPublic is not the earliest source work year`);
  }
  return errors;
}

function sourceLine(work) {
  return work.sourceLine;
}
function catalogueEntry(work) {
  return {
    slug: work.slug,
    title: work.title,
    author: work.author,
    genre: "prose",
    units: [{ index: 1, title: work.title, words: work.words }],
  };
}
function dateEntry(work) {
  return {
    year: work.year,
    kind: "first-publication",
    confidence: work.dateConfidence,
    sources: [...work.dateSources],
    checkedAt: work.dateCheckedAt,
  };
}
function bookEntry(work) {
  return {
    slug: work.slug,
    title: work.title,
    author: work.author,
    year: work.year,
    genre: "prose",
    section: "Prose",
    lazyWords: false,
    source: sourceLine(work),
    edition: work.edition,
    sourceUrl: work.sourceUrl,
    sourceTitle: work.sourceTitle,
    sourceType: work.sourceType,
    // Keep the reader page's public "NOTE" line clean; detailed extraction
    // notes live in the tracked source pack and onboarding report.
    notes: "",
    rights: work.rights,
    collection: source.collection,
    units: [{ index: 1, title: work.title, text: work.text, blocks: work.blocks, words: work.words, lines: work.lines }],
    catalogue_status: "public",
  };
}
function corpusFile(work) {
  return {
    slug: work.slug,
    title: work.title,
    author: work.author,
    year: work.year,
    genre: "prose",
    source: sourceLine(work),
    addition: true,
    rights: work.rights,
    edition: work.edition,
    sourceUrl: work.sourceUrl,
    sourceTitle: work.sourceTitle,
    sourceType: work.sourceType,
    sourceFile: work.sourceFile,
    sourceDocxSha256: work.sourceDocxSha256,
    retrieved: work.retrieved,
    notes: work.notes || "",
    dateConfidence: work.dateConfidence,
    dateSources: work.dateSources,
    checkedAt: work.dateCheckedAt,
    words: work.words,
    bytes: work.bytes,
    canonical: work.sha256,
    units: [{ title: work.title, text: work.text, words: work.words, lines: work.lines, usOnly: false }],
  };
}
function authorEntry(author) {
  return {
    box: author.box,
    born: author.born ?? null,
    died: author.died ?? null,
    firstPublic: author.firstPublic,
    source: author.source,
    confidence: author.confidence,
  };
}

function catalogueModule(entries) {
  const header = fs.readFileSync(CAT_PATH, "utf8").split(/\r?\n/)[0];
  return `${header}\nexport const CATALOGUE = ${JSON.stringify(entries, null, 2)};\n`;
}
function metaModule(authors, dates) {
  return `// Catalogue authority metadata.\nexport const AUTHOR_META = ${JSON.stringify(authors, null, 2)};\n\nexport const WORK_DATES = ${JSON.stringify(dates, null, 2)};\n`;
}

function makePlan() {
  const works = source.works;
  const nextCatalogue = CATALOGUE.map((entry) => ({ ...entry }));
  const catChanges = { add: [], update: [], unchanged: [] };
  for (const work of works) {
    const expected = catalogueEntry(work);
    const i = nextCatalogue.findIndex((entry) => entry.slug === work.slug);
    if (i < 0) { nextCatalogue.push(expected); catChanges.add.push(work.slug); }
    else if (!same(nextCatalogue[i], expected)) { nextCatalogue[i] = expected; catChanges.update.push(work.slug); }
    else catChanges.unchanged.push(work.slug);
  }

  const nextDates = { ...WORK_DATES };
  const dateChanges = { add: [], update: [], unchanged: [] };
  for (const work of works) {
    const expected = dateEntry(work);
    if (!(work.slug in nextDates)) { nextDates[work.slug] = expected; dateChanges.add.push(work.slug); }
    else if (!same(nextDates[work.slug], expected)) { nextDates[work.slug] = expected; dateChanges.update.push(work.slug); }
    else dateChanges.unchanged.push(work.slug);
  }

  const nextAuthors = { ...AUTHOR_META };
  const authorChanges = { add: [], update: [], unchanged: [] };
  for (const author of source.authors) {
    const current = nextAuthors[author.name];
    if (author.existing) {
      if (!current) throw new Error(`existing author missing from AUTHOR_META: ${author.name}`);
      const expected = { ...current, firstPublic: Math.min(current.firstPublic ?? author.firstPublic, author.firstPublic) };
      if (!same(current, expected)) { nextAuthors[author.name] = expected; authorChanges.update.push(author.name); }
      else authorChanges.unchanged.push(author.name);
    } else {
      const expected = authorEntry(author);
      if (!current) { nextAuthors[author.name] = expected; authorChanges.add.push(author.name); }
      else if (!same(current, expected)) { nextAuthors[author.name] = expected; authorChanges.update.push(author.name); }
      else authorChanges.unchanged.push(author.name);
    }
  }

  let nextBooks = null;
  const bookChanges = { add: [], update: [], unchanged: [] };
  if (fs.existsSync(BOOKS_JSON)) {
    const books = JSON.parse(fs.readFileSync(BOOKS_JSON, "utf8"));
    nextBooks = books.map((book) => ({ ...book }));
    for (const work of works) {
      const expected = bookEntry(work);
      const i = nextBooks.findIndex((book) => book.slug === work.slug);
      if (i < 0) { nextBooks.push(expected); bookChanges.add.push(work.slug); }
      else if (!same(nextBooks[i], expected)) { nextBooks[i] = expected; bookChanges.update.push(work.slug); }
      else bookChanges.unchanged.push(work.slug);
    }
  } else if (APPLY || VERIFY || VERIFY_CONTENT) {
    throw new Error(`books.json is missing: ${BOOKS_JSON}`);
  }

  return { nextCatalogue, nextDates, nextAuthors, nextBooks, catChanges, dateChanges, authorChanges, bookChanges };
}

function backupFile(file, label, stamp) {
  if (!fs.existsSync(file)) return null;
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  const destination = path.join(BACKUPS_DIR, `${label}.before-class-stories-${stamp}${path.extname(file)}`);
  fs.copyFileSync(file, destination);
  return destination;
}

function writeReports(plan, backups) {
  const works = source.works;
  const backupFiles = [backups.catalogue, backups.metadata, backups.booksJson, ...(backups.corpus || [])].filter(Boolean).map((file) => path.basename(file));
  const report = {
    generatedAt: new Date().toISOString(),
    action: "onboard HS3 English class-copy short stories",
    sourcePack: "docs/class-stories-source.json",
    sourceFolder: source.sourceFolder,
    corpus: "Passage Reading/books (machine-local via JOLLIMO_BOOKS)",
    backups: { directory: "Passage Reading/.backups (machine-local)", files: backupFiles },
    counts: {
      works: works.length,
      units: works.length,
      words: works.reduce((sum, work) => sum + work.words, 0),
      paragraphs: works.reduce((sum, work) => sum + work.paragraphs, 0),
      catalogueBefore: CATALOGUE.length,
      catalogueAfter: plan.nextCatalogue.length,
      authorsAdded: plan.authorChanges.add,
      authorsUpdated: plan.authorChanges.update,
    },
    thisApply: { catalogue: plan.catChanges, dates: plan.dateChanges, authors: plan.authorChanges, books: plan.bookChanges },
    thisApplyNote: "thisApply lists what this invocation changed; a re-run against an up-to-date tree reports no catalogue changes.",
    works: works.map((work) => ({
      slug: work.slug, title: work.title, author: work.author, year: work.year, words: work.words, paragraphs: work.paragraphs,
      sourceFile: work.sourceFile, sourceDocxSha256: work.sourceDocxSha256, sourceDocxBytes: work.sourceDocxBytes,
      sourceExtraction: work.sourceExtraction, edition: work.edition, publication: work.publication,
      sourceUrl: work.sourceUrl, referenceNotes: work.referenceNotes, rights: work.rights, notes: work.notes,
      sha256: work.sha256, bytes: work.bytes, dateConfidence: work.dateConfidence, dateSources: work.dateSources, dateCheckedAt: work.dateCheckedAt,
      classCopyClaim: work.classCopyClaim, fullDocumentWordCount: work.fullDocumentWordCount,
    })),
  };
  fs.writeFileSync(REPORT_JSON, JSON.stringify(report, null, 2) + "\n", "utf8");
  const md = [];
  md.push("# HS3 English class stories — catalogue onboarding", "");
  md.push(`Source pack: \`docs/class-stories-source.json\`. Script: \`scripts/onboard-class-stories.mjs\`. School source folder: \`${source.sourceFolder}\`.`);
  md.push("", `**${works.length} works added · ${works.length} reader units · ${works.reduce((sum, work) => sum + work.words, 0).toLocaleString("en-US")} words**`, "");
  md.push("| Slug | Title | Author | Year | Paragraphs | Words | Canonical SHA-256 |", "|---|---|---|---:|---:|---:|---|");
  for (const work of works) md.push(`| ${work.slug} | ${work.title} | ${work.author} | ${work.year} | ${work.paragraphs} | ${work.words.toLocaleString("en-US")} | \`${work.sha256}\` |`);
  md.push("", "All three texts are public domain in the United States and China. The canonical Jollimo text is the story text as supplied in the RDFZ HS3 English class copy; the copies remain outside the repository and their SHA-256 hashes are recorded below.", "");
  md.push("## Source copies and extraction", "");
  for (const work of works) {
    md.push(`### ${work.title} — ${work.author} (${work.year})`, "");
    md.push(`- Source docx: \`${work.sourceFile}\` (${work.sourceDocxBytes.toLocaleString("en-US")} bytes, SHA-256 \`${work.sourceDocxSha256}\`)`);
    md.push(`- Extraction: ${work.sourceExtraction}`);
    md.push(`- Edition: ${work.edition}`);
    md.push(`- Publication: ${work.publication}`);
    md.push(`- Public reference: ${work.referenceLabel} — ${work.sourceUrl}`);
    md.push(`- Reference comparison: ${work.referenceNotes}`);
    md.push(`- Rights: ${work.rights}`);
    md.push(`- Notes: ${work.notes}`, "");
  }
  md.push("## Word counts", "");
  md.push("Jollimo stores the whitespace-delimited word count of the canonical story text: **1,013** (Chopin), **1,208** (Saki) and **679** (Woolf).");
  md.push("Reconciliation with the supplied class-schedule counts:", "");
  md.push("- **The Story of an Hour — 1,022:** 1,013 story words + 5 title words + 4 whitespace tokens in the byline (“Kate Chopin · 1894”); the story alone is 1,013.");
  md.push("- **The Open Window — 1,607:** the whole-document scale. The docx paragraphs, including the question sheet, total 1,617 whitespace tokens; the story alone is 1,208, and the reader excludes the question sheet.");
  md.push("- **A Haunted House — approximately 700:** matches the 679-word story after the 18 reading-support glosses and all question/answer material are removed.", "");
  md.push("## Search", "");
  md.push("`scripts/build-search-index.mjs` indexes short units (up to 8,000 characters) in full so short stories remain searchable to their final line; longer units keep the first 4,000 characters. All three stories are fully indexed, and the full-text search index remains a lazily loaded file (about 13 MB after this onboarding).", "");
  md.push("## Reproduce", "");
  md.push("```powershell", "node scripts/onboard-class-stories.mjs --apply", "node scripts/build-reader.mjs --stage", "node scripts/build-search-index.mjs", "node scripts/onboard-class-stories.mjs --verify", "```", "");
  md.push("- `--apply` writes/upserts the three Book folders in the machine-local Passage Reading corpus, updates `rebuild-src/src/data/books.json`, `lib/catalogue.mjs` and `lib/catalogue-meta.mjs`, and writes this report. Existing files are backed up to `Passage Reading/.backups` first.");
  md.push("- `--verify` is read-only. It checks the source-pack hashes and word counts, catalogue entries, dates, author metadata, corpus files, `books.json`, generated book pages, author pages, shelf cards and search entries.");
  md.push("- Prerequisite: `--apply` needs the machine-local `rebuild-src/src/data/books.json` (gitignored) and the Passage Reading corpus present; a clean Git clone does not include them. The tracked source pack, this report and the generated pages are the durable record for these three works.");
  md.push("- The reader pages, shelf, search page and author pages are generated output; do not hand-edit them. Rebuild and stage them with the commands above.");
  md.push("- The source pack is the tracked canonical text for these works; `rebuild-src/src/data/books.json` is gitignored generated data and the Passage Reading corpus directory is machine-local.", "");
  fs.writeFileSync(REPORT_MD, md.join("\n"), "utf8");
}

function verifyContent() {
  const errors = validateSourcePack();
  const expectedAuthors = new Map();
  for (const author of source.authors || []) {
    const current = AUTHOR_META[author.name];
    if (!current) { errors.push(`AUTHOR_META missing ${author.name}`); continue; }
    if (author.existing) {
      const expected = { ...current, firstPublic: Math.min(current.firstPublic ?? author.firstPublic, author.firstPublic) };
      if (!same(current, expected)) errors.push(`AUTHOR_META ${author.name} does not reflect firstPublic ${expected.firstPublic}`);
    } else {
      const expected = authorEntry(author);
      if (!same(current, expected)) errors.push(`AUTHOR_META ${author.name} differs from the source pack`);
    }
  }
  const booksPath = BOOKS_JSON;
  const books = fs.existsSync(booksPath) ? JSON.parse(fs.readFileSync(booksPath, "utf8")) : null;
  for (const work of source.works || []) {
    const entry = CATALOGUE.find((book) => book.slug === work.slug);
    if (!entry) errors.push(`catalogue missing ${work.slug}`);
    else if (!same(entry, catalogueEntry(work))) errors.push(`catalogue entry differs for ${work.slug}`);
    if (!WORK_DATES[work.slug]) errors.push(`WORK_DATES missing ${work.slug}`);
    else if (!same(WORK_DATES[work.slug], dateEntry(work))) errors.push(`WORK_DATES differs for ${work.slug}`);
    const corpusPath = path.join(BOOKS_DIR, work.slug, "units.json");
    if (!fs.existsSync(corpusPath)) errors.push(`corpus units.json missing for ${work.slug} (${corpusPath})`);
    else {
      let corpus;
      try { corpus = JSON.parse(fs.readFileSync(corpusPath, "utf8")); } catch { errors.push(`corpus units.json is not valid JSON for ${work.slug}`); }
      if (corpus && !same(corpus, corpusFile(work))) errors.push(`corpus units.json differs for ${work.slug}`);
      if (corpus && sha256(corpus.units?.[0]?.text || "") !== work.sha256) errors.push(`corpus text hash differs for ${work.slug}`);
    }
    if (books) {
      const found = books.find((book) => book.slug === work.slug);
      if (!found) errors.push(`books.json missing ${work.slug}`);
      else if (!same(found, bookEntry(work))) errors.push(`books.json entry differs for ${work.slug}`);
    }
  }
  return { errors, books };
}

function decodeHtml(text) {
  return text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16))).replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

function readingWordSpans(html) {
  const start = html.indexOf('class="reading-body"');
  if (start < 0) return null;
  const end = html.indexOf("</article>", start);
  if (end < 0) return null;
  const body = html.slice(start, end);
  return [...body.matchAll(/<span class="(?:word|word noted)"[^>]*>([^<]*)<\/span>/g)].map((match) => decodeHtml(match[1]));
}

function verifyGenerated() {
  const errors = [];
  const shelfHtml = fs.existsSync(path.join(ROOT, "shelf", "index.html")) ? fs.readFileSync(path.join(ROOT, "shelf", "index.html"), "utf8") : "";
  const searchPath = path.join(ROOT, "search-index.json");
  const search = fs.existsSync(searchPath) ? JSON.parse(fs.readFileSync(searchPath, "utf8")) : [];
  for (const work of source.works) {
    const bookIndex = path.join(ROOT, "book", work.slug, "index.html");
    const unitPage = path.join(ROOT, "book", work.slug, "1", "index.html");
    if (!fs.existsSync(bookIndex)) errors.push(`missing generated book index /book/${work.slug}/`);
    else if (!fs.readFileSync(bookIndex, "utf8").includes(work.title)) errors.push(`generated book index lacks the title: /book/${work.slug}/`);
    if (!fs.existsSync(unitPage)) errors.push(`missing generated unit page /book/${work.slug}/1/`);
    else {
      const html = fs.readFileSync(unitPage, "utf8");
      if (!html.includes(`data-book="${work.slug}"`)) errors.push(`generated unit page lacks data-book: /book/${work.slug}/1/`);
      if (!html.includes("reading-body")) errors.push(`generated unit page lacks the reading body: /book/${work.slug}/1/`);
      if (!html.includes(work.title)) errors.push(`generated unit page lacks the title: /book/${work.slug}/1/`);
      const expectedWords = work.text.split(/\s+/).filter(Boolean);
      const pageWords = readingWordSpans(html);
      if (!pageWords) errors.push(`generated unit page has no readable word spans: /book/${work.slug}/1/`);
      else if (pageWords.length !== expectedWords.length) errors.push(`generated story word count differs for ${work.slug}: ${pageWords.length} on page, ${expectedWords.length} in the source pack`);
      else {
        const at = pageWords.findIndex((word, index) => word !== expectedWords[index]);
        if (at >= 0) errors.push(`generated story text differs for ${work.slug} at word ${at + 1}: "${pageWords[at]}" on page, "${expectedWords[at]}" in the source pack`);
      }
    }
    if (!shelfHtml.includes(work.slug) || !shelfHtml.includes(work.title)) errors.push(`shelf/index.html lacks a card for ${work.slug}`);
    const rows = search.filter((row) => row.href === `/book/${work.slug}/1/`);
    if (rows.length !== 1) errors.push(`search-index.json should have one row for ${work.slug}, found ${rows.length}`);
    else if (rows[0].title !== work.title || rows[0].author !== work.author) errors.push(`search-index.json row differs for ${work.slug}`);
    else if (work.text.length <= 8000) {
      const tail = work.text.replace(/\s+/g, " ").trim().slice(-80);
      if (!rows[0].text.endsWith(tail)) errors.push(`search-index.json does not index ${work.slug} to its ending (short units must be indexed in full)`);
    }
    const authorSlug = slugify(work.author);
    const authorPage = path.join(ROOT, "writers", authorSlug, "index.html");
    if (!fs.existsSync(authorPage)) errors.push(`missing author page /writers/${authorSlug}/`);
    else if (!fs.readFileSync(authorPage, "utf8").includes(work.title)) errors.push(`author page /writers/${authorSlug}/ lacks ${work.title}`);
  }
  return errors;
}

const validationErrors = validateSourcePack();
if (validationErrors.length) {
  console.error("source pack is invalid:");
  for (const error of validationErrors) console.error("  " + error);
  process.exit(1);
}

const plan = makePlan();

if (VERIFY || VERIFY_CONTENT) {
  const content = verifyContent();
  const generatedErrors = VERIFY ? verifyGenerated() : [];
  const errors = [...content.errors, ...generatedErrors];
  console.log(JSON.stringify({
    ok: errors.length === 0,
    mode: VERIFY ? "verify" : "verify-content",
    sourcePack: "docs/class-stories-source.json",
    catalogueWorks: CATALOGUE.length,
    works: source.works.map((work) => ({ slug: work.slug, title: work.title, words: work.words, sha256: work.sha256 })),
    checks: {
      sourcePack: "passed",
      catalogue: content.errors.some((e) => e.startsWith("catalogue")) ? "failed" : "passed",
      metadata: content.errors.some((e) => e.startsWith("WORK_DATES") || e.startsWith("AUTHOR_META")) ? "failed" : "passed",
      corpus: content.errors.some((e) => e.startsWith("corpus")) ? "failed" : "passed",
      booksJson: content.errors.some((e) => e.startsWith("books.json")) ? "failed" : "passed",
      generatedPages: VERIFY ? (generatedErrors.length ? "failed" : "passed") : "not checked",
    },
    errors,
  }, null, 2));
  if (errors.length) process.exit(1);
  process.exit(0);
}

const summary = {
  mode: APPLY ? "apply" : "dry-run",
  works: source.works.length,
  newWorks: plan.bookChanges.add.length,
  catalogueBefore: CATALOGUE.length,
  catalogueAfter: plan.nextCatalogue.length,
  changes: {
    catalogue: { add: plan.catChanges.add, update: plan.catChanges.update, unchanged: plan.catChanges.unchanged },
    dates: { add: plan.dateChanges.add, update: plan.dateChanges.update, unchanged: plan.dateChanges.unchanged },
    authors: { add: plan.authorChanges.add, update: plan.authorChanges.update, unchanged: plan.authorChanges.unchanged },
    books: { add: plan.bookChanges.add, update: plan.bookChanges.update, unchanged: plan.bookChanges.unchanged },
  },
};

if (!APPLY) {
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backups = {
  catalogue: backupFile(CAT_PATH, "catalogue.mjs", stamp),
  metadata: backupFile(META_PATH, "catalogue-meta.mjs", stamp),
  booksJson: backupFile(BOOKS_JSON, "books.json", stamp),
  corpus: [],
};
for (const work of source.works) {
  const corpusPath = path.join(BOOKS_DIR, work.slug, "units.json");
  if (fs.existsSync(corpusPath)) backups.corpus.push(backupFile(corpusPath, `${work.slug}.units`, stamp));
}

// 1. Machine-local corpus Book folders.
for (const work of source.works) {
  const dir = path.join(BOOKS_DIR, work.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "units.json"), JSON.stringify(corpusFile(work), null, 2) + "\n", "utf8");
}

// 2. books.json (generated, gitignored).
if (!plan.nextBooks) throw new Error("books.json is required for --apply");
fs.writeFileSync(BOOKS_JSON, JSON.stringify(plan.nextBooks, null, 2), "utf8");

// 3. The public catalogue and its authority metadata.
fs.writeFileSync(CAT_PATH, catalogueModule(plan.nextCatalogue), "utf8");
fs.writeFileSync(META_PATH, metaModule(plan.nextAuthors, plan.nextDates), "utf8");

// 4. Reports and a fresh-process content check (generated pages are checked after the reader build).
writeReports(plan, backups);
execFileSync(process.execPath, [SCRIPT_FILE, "--verify-content"], { stdio: "inherit" });
console.log(JSON.stringify({ ...summary, applied: true, backups }, null, 2));
