#!/usr/bin/env node
// Onboard or refresh the Andrew Marvell poetry catalogue in Jollimo.
//
// Source pack: docs/marvell-catalogue-source.json (texts, blocks, provenance,
// dates, hashes, AllPoetry checklist). Every work in the pack is upserted, so
// the script is safe to re-run after a source correction.
//
// Modes:
//   node scripts/onboard-marvell-catalogue.mjs            dry-run / plan
//   node scripts/onboard-marvell-catalogue.mjs --apply    write + post-import check
//   node scripts/onboard-marvell-catalogue.mjs --verify   read-only full verification
//
// Set JOLLIMO_BOOKS to the Passage Reading corpus books folder and
// JOLLIMO_BACKUPS to the backup folder if they are not the machine-local
// siblings of this repository.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(ROOT, "docs", "marvell-catalogue-source.json");
const RAW_LIST = path.join(ROOT, "docs", "allpoetry-marvell-list.json");
const BOOKS_DIR = process.env.JOLLIMO_BOOKS || path.resolve(ROOT, "..", "..", "Passage Reading", "books");
const BACKUPS_DIR = process.env.JOLLIMO_BACKUPS || path.resolve(ROOT, "..", "..", "Passage Reading", ".backups");
const BOOKS_JSON = path.join(ROOT, "rebuild-src", "src", "data", "books.json");
const CAT_PATH = path.join(ROOT, "lib", "catalogue.mjs");
const META_PATH = path.join(ROOT, "lib", "catalogue-meta.mjs");
const APPLY = process.argv.includes("--apply");
const VERIFY = process.argv.includes("--verify");
if (APPLY && VERIFY) throw new Error("Use either --apply or --verify, not both.");

const EXTRA_AITKEN_SLUGS = new Set([
  "poem-andrew-marvell-upon-the-death-of-the-lord-hastings",
  "poem-andrew-marvell-the-loyal-scot",
  "poem-andrew-marvell-in-eandem-reginae-sueciae-transmissam",
  "poem-andrew-marvell-ad-regem-carolum-parodia",
  "poem-andrew-marvell-to-king-charles-i-greek-epigram",
]);
const ALLOWED_CONFIDENCE = new Set(["verified", "probable"]);

const { CATALOGUE } = await import("../lib/catalogue.mjs");
const { AUTHOR_META, WORK_DATES } = await import("../lib/catalogue-meta.mjs");

const source = JSON.parse(fs.readFileSync(SOURCE, "utf8"));
const rawList = JSON.parse(fs.readFileSync(RAW_LIST, "utf8"));
const norm = (value) => String(value || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
const slugify = (value) => String(value || "").normalize("NFKD").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const sourceLine = (work) => `Andrew Marvell · ${work.edition} · ${work.sourceUrl}`;

function validateSourcePack() {
  const errors = [];
  if (source.author !== "Andrew Marvell") errors.push("source pack author is not Andrew Marvell");
  const works = source.works || [];
  if (!works.length) errors.push("source pack has no works");
  const slugs = new Set();
  const titleAuthors = new Set();
  for (const work of works) {
    const label = work.slug || work.title || "(unnamed work)";
    if (!["existing", "new"].includes(work.kind)) errors.push(`${label}: bad kind`);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(work.slug || "")) errors.push(`${label}: bad slug`);
    if (slugs.has(work.slug)) errors.push(`${label}: duplicate slug`);
    slugs.add(work.slug);
    const key = `${norm(work.title)}::${norm(work.author)}`;
    if (titleAuthors.has(key)) errors.push(`${label}: duplicate title/author`);
    titleAuthors.add(key);
    if (!work.edition || !work.sourceUrl || !work.sourceType || !work.rights) errors.push(`${label}: incomplete provenance`);
    if (!Array.isArray(work.blocks) || !work.blocks.length) {
      errors.push(`${label}: no blocks`);
    } else {
      if (work.blocks.some((b) => b.kind !== "stanza" || !Array.isArray(b.lines) || !b.lines.length)) errors.push(`${label}: bad block`);
      const flat = work.blocks.flatMap((b) => b.lines);
      if (flat.length !== work.lines) errors.push(`${label}: line count mismatch`);
      if (work.blocks.map((b) => b.lines.join("\n")).join("\n\n") !== work.text) errors.push(`${label}: text/block mismatch`);
    }
    const words = (String(work.text || "").trim().match(/\S+/g) || []).length;
    if (words !== work.words) errors.push(`${label}: word count mismatch`);
    if (Buffer.byteLength(work.text || "") !== work.bytes) errors.push(`${label}: byte count mismatch`);
    if (crypto.createHash("sha256").update(work.text || "").digest("hex") !== work.sha256) errors.push(`${label}: sha256 mismatch`);
    if (!Number.isInteger(work.year)) errors.push(`${label}: bad year`);
    if (!ALLOWED_CONFIDENCE.has(work.dateConfidence)) errors.push(`${label}: bad date confidence`);
    if (!Array.isArray(work.dateSources) || !work.dateSources.length) errors.push(`${label}: no date sources`);
    if (!work.dateCheckedAt) errors.push(`${label}: no date checkedAt`);
  }
  if (!source.allpoetryList || !Array.isArray(source.allpoetryList.rows)) {
    errors.push("no raw AllPoetry list in source pack");
  } else if (source.allpoetryList.rows.length !== source.allpoetryChecklist.length) {
    errors.push("AllPoetry checklist row count differs from raw list");
  } else {
    for (let i = 0; i < source.allpoetryList.rows.length; i++) {
      const raw = source.allpoetryList.rows[i];
      const row = source.allpoetryChecklist[i];
      if (row.allpoetry !== raw.title) errors.push(`AllPoetry row ${i + 1}: title differs from capture`);
      if (row.href !== raw.href) errors.push(`AllPoetry row ${i + 1}: href differs from capture`);
    }
  }
  for (let i = 0; i < rawList.rows.length; i++) {
    const raw = rawList.rows[i];
    const row = source.allpoetryList.rows[i];
    if (raw.title !== row.title || raw.href !== row.href) errors.push(`raw AllPoetry snapshot row ${i + 1} differs from source pack`);
  }
  const outcomes = {};
  const mapped = new Set();
  for (const row of source.allpoetryChecklist) {
    outcomes[row.outcome] = (outcomes[row.outcome] || 0) + 1;
    if (!["catalogue", "excluded"].includes(row.outcome)) errors.push(`AllPoetry row ${row.allpoetry}: unresolved outcome`);
    if (row.outcome === "catalogue") {
      if (!slugs.has(row.slug)) errors.push(`AllPoetry row ${row.allpoetry}: missing catalogue slug`);
      mapped.add(row.slug);
    }
  }
  for (const work of works) {
    if (!mapped.has(work.slug) && !EXTRA_AITKEN_SLUGS.has(work.slug)) errors.push(`${work.title}: neither mapped from AllPoetry nor an allowed Aitken addition`);
  }
  for (const slug of EXTRA_AITKEN_SLUGS) {
    if (!slugs.has(slug)) errors.push(`missing allowed Aitken addition ${slug}`);
    if (mapped.has(slug)) errors.push(`Aitken addition ${slug} unexpectedly appears in AllPoetry mapping`);
  }
  return { errors, outcomes };
}

function catalogueEntry(work) {
  return {
    slug: work.slug,
    title: work.title,
    author: work.author,
    genre: "poetry",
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
    genre: "poetry",
    section: "Poetry",
    lazyWords: false,
    source: sourceLine(work),
    edition: work.edition,
    sourceUrl: work.sourceUrl,
    sourceTitle: work.sourceTitle,
    sourceType: work.sourceType,
    notes: work.notes || "",
    rights: work.rights,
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
    genre: "poetry",
    source: sourceLine(work),
    addition: true,
    rights: work.rights,
    edition: work.edition,
    sourceUrl: work.sourceUrl,
    sourceTitle: work.sourceTitle,
    sourceType: work.sourceType,
    retrieved: work.retrieved,
    notes: work.notes || "",
    dateConfidence: work.dateConfidence,
    dateSources: work.dateSources,
    words: work.words,
    bytes: work.bytes,
    canonical: work.sha256,
    units: [{ title: work.title, text: work.text, words: work.words, lines: work.lines, usOnly: false }],
  };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");

function catalogueModule(entries) {
  const header = fs.readFileSync(CAT_PATH, "utf8").split(/\r?\n/)[0];
  return `${header}\nexport const CATALOGUE = ${JSON.stringify(entries, null, 2)};\n`;
}
function metaModule(dates) {
  return `// Catalogue authority metadata.\nexport const AUTHOR_META = ${JSON.stringify(AUTHOR_META, null, 2)};\n\nexport const WORK_DATES = ${JSON.stringify(dates, null, 2)};\n`;
}

function makePlan() {
  const works = source.works;
  const catalogueBefore = CATALOGUE.length;
  let nextCatalogue = CATALOGUE.map((entry) => ({ ...entry }));
  const catChanges = { add: [], update: [], unchanged: [] };
  for (const work of works) {
    const expected = catalogueEntry(work);
    const i = nextCatalogue.findIndex((entry) => entry.slug === work.slug);
    if (i < 0) {
      nextCatalogue.push(expected);
      catChanges.add.push(work.slug);
    } else if (!same(nextCatalogue[i], expected)) {
      nextCatalogue[i] = expected;
      catChanges.update.push(work.slug);
    } else {
      catChanges.unchanged.push(work.slug);
    }
  }
  const nextDates = { ...WORK_DATES };
  const dateChanges = { add: [], update: [], unchanged: [] };
  for (const work of works) {
    const expected = dateEntry(work);
    if (!(work.slug in nextDates)) {
      nextDates[work.slug] = expected;
      dateChanges.add.push(work.slug);
    } else if (!same(nextDates[work.slug], expected)) {
      nextDates[work.slug] = expected;
      dateChanges.update.push(work.slug);
    } else {
      dateChanges.unchanged.push(work.slug);
    }
  }

  let books = null;
  let bookChanges = { add: [], update: [], unchanged: [] };
  const nextBooks = books;
  if (fs.existsSync(BOOKS_JSON)) {
    books = JSON.parse(fs.readFileSync(BOOKS_JSON, "utf8"));
    const working = books.map((book) => ({ ...book }));
    for (const work of works) {
      const expectedBase = bookEntry(work);
      const i = working.findIndex((book) => book.slug === work.slug);
      let expected = expectedBase;
      if (work.kind === "existing" && i >= 0) {
        // Preserve the existing work's recorded rights and any unknown fields.
        expected = { ...expectedBase, ...working[i], ...expectedBase, rights: working[i].rights ?? expectedBase.rights };
      }
      if (i < 0) {
        working.push(expected);
        bookChanges.add.push(work.slug);
      } else if (!same(working[i], expected)) {
        working[i] = expected;
        bookChanges.update.push(work.slug);
      } else {
        bookChanges.unchanged.push(work.slug);
      }
    }
    // Store as an in-place array for the apply step.
    bookPlan.next = working;
  } else {
    bookChanges = null;
  }
  return {
    nextCatalogue,
    nextDates,
    nextBooks: bookPlan.next,
    catChanges,
    dateChanges,
    bookChanges,
    catalogueBefore,
    catalogueAfter: nextCatalogue.length,
    summary: {
      mode: APPLY ? "apply" : VERIFY ? "verify" : "dry-run",
      works: works.length,
      newWorks: works.filter((w) => w.kind === "new").length,
      existing: works.filter((w) => w.kind === "existing").length,
      catalogueBefore,
      catalogueAfter: nextCatalogue.length,
      catalogueChanges: { add: catChanges.add.length, update: catChanges.update.length, unchanged: catChanges.unchanged.length },
      dateChanges: { add: dateChanges.add.length, update: dateChanges.update.length, unchanged: dateChanges.unchanged.length },
      bookChanges: bookChanges ? { add: bookChanges.add.length, update: bookChanges.update.length, unchanged: bookChanges.unchanged.length } : null,
      allpoetryChecklistRows: source.allpoetryChecklist.length,
      allpoetryOutcomes: source.allpoetryChecklist.reduce((acc, row) => { acc[row.outcome] = (acc[row.outcome] || 0) + 1; return acc; }, {}),
      addedFromAitkenBeyondAllPoetry: [...EXTRA_AITKEN_SLUGS],
    },
  };
}
const bookPlan = { next: null };

function backupFile(file, label, stamp) {
  if (!fs.existsSync(file)) return null;
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  const destination = path.join(BACKUPS_DIR, `${label}.before-marvell-${stamp}${path.extname(file)}`);
  fs.copyFileSync(file, destination);
  return destination;
}

function writeReports() {
  const works = source.works;
  const added = works.filter((w) => w.kind === "new");
  const existing = works.filter((w) => w.kind === "existing");
  const counts = {};
  for (const work of works) counts[work.year] = (counts[work.year] || 0) + 1;
  const confidence = {};
  for (const work of works) confidence[work.dateConfidence] = (confidence[work.dateConfidence] || 0) + 1;
  const report = {
    generatedAt: new Date().toISOString(),
    author: source.author,
    action: "onboard/refresh Andrew Marvell catalogue",
    sourcePack: "docs/marvell-catalogue-source.json",
    rawAllPoetryList: "docs/allpoetry-marvell-list.json",
    corpus: BOOKS_DIR,
    counts: {
      works: works.length,
      newWorks: added.length,
      existingWorks: existing.length,
      yearDistribution: counts,
      dateConfidence: confidence,
      allpoetryChecklistRows: source.allpoetryChecklist.length,
      allpoetryOutcomes: source.allpoetryChecklist.reduce((acc, row) => { acc[row.outcome] = (acc[row.outcome] || 0) + 1; return acc; }, {}),
    },
    scope: {
      statement: "62 distinct Andrew Marvell poems: the poems printed in the 1681 Miscellaneous Poems (including the complete 324-line Protector poem from Aitken 1898 and the pre-existing modernised Coy Mistress), the 1689 poems on the AllPoetry list, the other AllPoetry checklist works, the complete Aitken 1898 poetical canon, and the 1689 Douglas episode retained inside Last Instructions to a Painter.",
      allPoetryList: source.allpoetryList,
      addedBeyondAllPoetry: added.filter((w) => EXTRA_AITKEN_SLUGS.has(w.slug)).map((w) => ({ slug: w.slug, title: w.title, year: w.year, sourceType: w.sourceType, sourceUrl: w.sourceUrl })),
      excludedProseAndDedicationsFrom1681: [
        "To the Reader — Mary Marvell's prose preface to the 1681 folio, not an Andrew Marvell poem.",
        "To Sir John Trott — prose dedication, not a poem.",
        "Janae Oxenbrigiae Epitaphium — Latin prose epitaph.",
        "The first 'An Epitaph upon —' entry (the prose epitaph; the 20-line verse 'An Epitaph upon —' is catalogued).",
      ],
    },
    works: works.map((w) => ({
      kind: w.kind, slug: w.slug, title: w.title, year: w.year, lines: w.lines, words: w.words, bytes: w.bytes,
      sourceType: w.sourceType, sourceTitle: w.sourceTitle, sourceUrl: w.sourceUrl, edition: w.edition,
      rights: w.rights, notes: w.notes || "", sha256: w.sha256,
      dateConfidence: w.dateConfidence, dateSources: w.dateSources, dateCheckedAt: w.dateCheckedAt,
    })),
    existingWorks: existing.map((w) => ({ slug: w.slug, title: w.title, note: "pre-existing modernised text; recorded from the installed book and left unchanged" })),
    allpoetryChecklist: source.allpoetryChecklist,
    excludedAllPoetryEntries: source.excludedAllPoetryEntries,
  };
  fs.writeFileSync(path.join(ROOT, "docs", "marvell-catalogue-onboarding.json"), JSON.stringify(report, null, 2) + "\n", "utf8");

  const md = [];
  md.push("# Andrew Marvell catalogue onboarding", "");
  md.push(`Generated ${report.generatedAt}. Source pack: \`docs/marvell-catalogue-source.json\`. Raw AllPoetry list snapshot: \`docs/allpoetry-marvell-list.json\`. Onboarding script: \`scripts/onboard-marvell-catalogue.mjs\` (dry-run by default; \`--apply\` upserts; \`--verify\` re-checks everything including generated reader pages).`, "");
  md.push("## Scope", "");
  md.push(`- **${works.length} distinct Andrew Marvell poems** are in the catalogue: the pre-existing *To His Coy Mistress*, **${added.length}** added works, and every poem printed in Aitken's 1898 edition.`);
  md.push("- **All 62 AllPoetry rows are accounted for**: 58 rows map to catalogue works (57 distinct slugs; the two Blake victory rows map to the same work), and 4 rows are excerpts, variants or duplicate listings (below).");
  md.push("- The 62-row AllPoetry list is not a complete Marvell bibliography. Five works absent from it were added from Aitken 1898 and early printings: *Upon the Death of the Lord Hastings*, *The Loyal Scot*, the Latin *In eandem Reginae Sueciae transmissam*, *Ad Regem Carolum, Parodia*, and the Greek epigram *To King Charles I*.");
  if (source.scopeNote) md.push(`- **Scope boundary.** ${source.scopeNote}`);
  md.push("- Four 1681 prose/dedication pages are deliberately not poems and are not in the poetry catalogue:");
  for (const entry of report.scope.excludedProseAndDedicationsFrom1681) md.push(`  - ${entry}`);
  md.push("");
  md.push("## First-publication corrections", "");
  md.push("The 1681 folio is the text source for 54 of the works, but it is not the first printing of all of them. The following dates were corrected from the first printings (and are recorded with their sources in `dateSources`):", "");
  md.push("| Work | First published | Note |", "|---|---:|---|");
  md.push("| Dignissimo suo Amico Doctori Wittie | 1651 | Prefatory Latin poem in Robert Witty's translation of Primerosius, *Popular Errours* |");
  md.push("| To His Worthy Friend Doctor Witty upon His Translation of the Popular Errors | 1651 | In the same 1651 volume |");
  md.push("| The First Anniversary of the Government under His Highness the Lord Protector | 1655 | Quarto pamphlet |");
  md.push("| On Mr. Milton's Paradise Lost | 1674 | In the 1674 edition of *Paradise Lost* |");
  md.push("| On the Victory Obtained by Blake | 1674 | First printed, abridged, in John Bulteel's *A New Collection of Poems and Songs* (1674) |");
  md.push("| To Christina, Queen of Sweden (Englishing) | 1694 | Printed in *Chorus Poetarum* (1694); AllPoetry's 1699 date is the Toland reprint |", "");
  md.push("## Source replacements", "");
  md.push("- **Last Instructions to a Painter** — 1689 *Third Part of the Collection of Poems on Affairs of State*, EEBO-TCP A64512 (CC0 1.0), 948 lines in 47 stanzas. Replaces the AllPoetry text, which appended the separate poem *To the King*. The 1689 Douglas episode is included; the separate *To the King* is not.");
  md.push("- **Nostradamus's Prophecy** — 1689 *A Collection of Poems on Affairs of State*, EEBO-TCP A80112 (CC0 1.0), 50 lines in 2 stanzas. Replaces the 46-line AllPoetry text. Attribution is doubtful and is stated on the reader page.");
  md.push("- **To His Noble Friend, Mr. Richard Lovelace, Upon His Poems** — 1649 *Lucasta* commendatory verses, text of W. Carew Hazlitt's 1864 edition (Project Gutenberg eBook #703), 51 lines including the salutation 'Sir,' in 3 stanzas. Replaces the AllPoetry text, which omitted a line.");
  md.push("- **To Christina, Queen of Sweden** — the 1694 *Chorus Poetarum* Englishing by Sir F. S. (Sir Fleetwood Shepheard), EEBO-TCP A29976 (CC0 1.0), 8 lines. The Latin original is catalogued separately.");
  md.push("- **A Poem upon the Death of His Late Highness the Lord Protector** — complete 324-line text from Aitken (1898), replacing the incomplete 184-line 1681 folio printing. Aitken's footnotes and page furniture are not part of the poem.");
  md.push("- **To His Coy Mistress** — the pre-existing modernised class-anthology text (matching poets.org) is recorded exactly in the source pack. Its installed text hash is recorded; its corpus `canonical` is rehashed to the text SHA-256 (the old stored canonical did not match its text). The reading text itself is not changed.", "");
  md.push("- **Reader provenance** — every unit page and book landing page now renders an \"About this text\" block with the edition, a source link, rights, and any attribution or textual notes. The doubtful authorship of *Nostradamus's Prophecy*, the translator of *To Christina*, and the incomplete 1681 printing of the *Protector* poem are therefore visible to readers.", "");
  md.push("## AllPoetry accounting", "");
  md.push(`- Raw snapshot: ${source.allpoetryList.rows.length} rows from \`${source.allpoetryList.url}\`, recorded in \`docs/allpoetry-marvell-list.json\` with the original row titles and hrefs. The checklist in the source pack is compared row-by-row against that snapshot.`);
  md.push("- 58 rows map to catalogue works; 4 are excluded:"); 
  for (const entry of source.excludedAllPoetryEntries) md.push(`  - **${entry.allpoetry}** — ${entry.reason}`);
  md.push("");
  md.push("## Works", "");
  md.push("| Work | First published | Text source | Lines | Words | SHA-256 |", "|---|---:|---|---:|---:|---|");
  for (const work of works) md.push(`| [${work.title}](/book/${work.slug}/1/) | ${work.year} | ${work.sourceType} | ${work.lines} | ${work.words} | \`${work.sha256}\` |`);
  md.push("", "## Verification", "");
  md.push("- Every work in the source pack is hash-checked before writing.");
  md.push("- `node scripts/onboard-marvell-catalogue.mjs --apply` writes the corpus, `books.json`, catalogue, metadata and these reports, then verifies the imported hashes.");
  md.push("- `node scripts/onboard-marvell-catalogue.mjs --verify` re-verifies the source pack, corpus, catalogue, dates, `books.json`, and the generated reader pages (text, line and stanza counts).");
  md.push("- `npm test`, `node scripts/audit-release.mjs`, `node scripts/build-reader.mjs --check` and a real-browser pass are the release gates."); 
  md.push("");
  md.push("The machine-readable plan, raw list, checklist and per-work provenance are in [`marvell-catalogue-onboarding.json`](marvell-catalogue-onboarding.json); the source texts are in [`marvell-catalogue-source.json`](marvell-catalogue-source.json).", "");
  fs.writeFileSync(path.join(ROOT, "docs", "marvell-catalogue-onboarding.md"), md.join("\n"), "utf8");
}

function readBooksJson() {
  if (!fs.existsSync(BOOKS_JSON)) return null;
  return JSON.parse(fs.readFileSync(BOOKS_JSON, "utf8"));
}

async function verifyInstalled({ includePages }) {
  const errors = [];
  const { CATALOGUE: freshCatalogue } = await import(pathToFileURL(CAT_PATH).href + `?v=${Date.now()}${Math.random()}`);
  const { WORK_DATES: freshDates } = await import(pathToFileURL(META_PATH).href + `?v=${Date.now()}${Math.random()}`);
  const freshBooks = readBooksJson();
  if (!freshBooks) errors.push(`missing ${BOOKS_JSON}`);
  const booksBySlug = new Map((freshBooks || []).map((b) => [b.slug, b]));
  const catBySlug = new Map(freshCatalogue.map((b) => [b.slug, b]));
  for (const work of source.works) {
    const cat = catBySlug.get(work.slug);
    if (!cat) errors.push(`${work.slug}: missing from catalogue`);
    else if (!same(cat, catalogueEntry(work))) errors.push(`${work.slug}: catalogue entry stale`);
    const date = freshDates[work.slug];
    if (!date) errors.push(`${work.slug}: missing date metadata`);
    else if (!same(date, dateEntry(work))) errors.push(`${work.slug}: date metadata stale`);
    const book = booksBySlug.get(work.slug);
    if (!book) {
      errors.push(`${work.slug}: missing from books.json`);
    } else {
      const unit = book.units?.[0];
      if (!unit || unit.text !== work.text) errors.push(`${work.slug}: books.json text mismatch`);
      else if (sha256(unit.text) !== work.sha256) errors.push(`${work.slug}: books.json hash mismatch`);
      if (unit && (unit.words !== work.words || unit.lines !== work.lines)) errors.push(`${work.slug}: books.json count mismatch`);
      for (const field of ["title", "edition", "sourceUrl", "sourceType", "notes"]) {
        const expected = field === "title" ? work.title : work[field] || "";
        if (book[field] !== expected) errors.push(`${work.slug}: books.json ${field} stale`);
      }
    }
    const corpusPath = path.join(BOOKS_DIR, work.slug, "units.json");
    if (!fs.existsSync(corpusPath)) {
      errors.push(`${work.slug}: missing corpus file ${corpusPath}`);
    } else {
      const corpus = JSON.parse(fs.readFileSync(corpusPath, "utf8"));
      const unit = corpus.units?.[0];
      if (!unit || unit.text !== work.text) errors.push(`${work.slug}: corpus text mismatch`);
      else if (sha256(unit.text) !== work.sha256) errors.push(`${work.slug}: corpus text hash mismatch`);
      if (unit && unit.words !== work.words) errors.push(`${work.slug}: corpus words mismatch`);
      if (corpus.canonical !== work.sha256) errors.push(`${work.slug}: corpus canonical ${corpus.canonical} != ${work.sha256}`);
    }
    if (includePages) {
      const pagePath = path.join(ROOT, "book", work.slug, "1", "index.html");
      if (!fs.existsSync(pagePath)) {
        errors.push(`${work.slug}: missing generated reader page`);
      } else {
        const html = fs.readFileSync(pagePath, "utf8");
        const dom = new JSDOM(html);
        const doc = dom.window.document;
        const expectedLines = work.blocks.flatMap((b) => b.lines).map((line) => line.replace(/\s+/g, " ").trim());
        const actualLines = Array.from(doc.querySelectorAll(".reading-body span.line")).map((el) => String(el.textContent || "").replace(/\s+/g, " ").trim());
        if (actualLines.length !== expectedLines.length) errors.push(`${work.slug}: page has ${actualLines.length} lines, expected ${expectedLines.length}`);
        else {
          const firstDiff = actualLines.findIndex((line, i) => line !== expectedLines[i]);
          if (firstDiff >= 0) errors.push(`${work.slug}: page line ${firstDiff + 1} differs: ${JSON.stringify(actualLines[firstDiff])} != ${JSON.stringify(expectedLines[firstDiff])}`);
        }
        const actualStanzas = doc.querySelectorAll(".reading-body p.stanza").length;
        if (actualStanzas !== work.blocks.length) errors.push(`${work.slug}: page has ${actualStanzas} stanzas, expected ${work.blocks.length}`);
      }
    }
  }
  return errors;
}

/* -------------------------------------------------------------------------- */
/* Main                                                                        */
/* -------------------------------------------------------------------------- */

const validation = validateSourcePack();
if (validation.errors.length) {
  console.error(validation.errors.join("\n"));
  process.exit(1);
}

const plan = makePlan();
const summary = plan.summary;

if (VERIFY) {
  const errors = await verifyInstalled({ includePages: true });
  console.log(JSON.stringify({ mode: "verify", ...summary, errors: errors.length, details: errors.slice(0, 30) }, null, 2));
  if (errors.length) process.exit(1);
  process.exit(0);
}

console.log(JSON.stringify({
  mode: APPLY ? "apply" : "dry-run",
  ...summary,
  wouldChange: {
    catalogue: plan.catChanges.add.length + plan.catChanges.update.length,
    dates: plan.dateChanges.add.length + plan.dateChanges.update.length,
    books: plan.bookChanges ? plan.bookChanges.add.length + plan.bookChanges.update.length : "books.json missing",
  },
}, null, 2));

if (!APPLY) {
  if (!bookPlan.next && !fs.existsSync(BOOKS_JSON)) {
    console.log("\nbooks.json is not present; dry-run could not inspect it. Use --apply on a machine with the built books.json to write.");
  }
  console.log("\nDry run only. Re-run with --apply to write. Use --verify for a full read-only verification.");
  process.exit(0);
}

if (!bookPlan.next) throw new Error(`books.json is required for --apply: ${BOOKS_JSON}`);
const stamp = new Date().toISOString().replace(/[:.]/g, "-");

// Back up the three tracked surfaces and books.json before writing.
for (const [file, label] of [[CAT_PATH, "catalogue.mjs"], [META_PATH, "catalogue-meta.mjs"], [BOOKS_JSON, "books.json"]]) {
  const backup = backupFile(file, label, stamp);
  if (backup) console.log("backup:", backup);
}

// --- corpus books ---
let corpusWrites = 0;
for (const work of source.works) {
  const destination = path.join(BOOKS_DIR, work.slug);
  const file = path.join(destination, "units.json");
  fs.mkdirSync(destination, { recursive: true });
  if (work.kind === "existing") {
    if (!fs.existsSync(file)) throw new Error(`existing corpus file missing: ${file}`);
    const current = JSON.parse(fs.readFileSync(file, "utf8"));
    const unit = current.units?.[0];
    if (!unit || unit.text !== work.text) throw new Error(`existing corpus text does not match the manifest: ${file}`);
    const next = { ...current, canonical: work.sha256 };
    if (!same(current, next)) {
      backupFile(file, `corpus-${work.slug}`, stamp);
      fs.writeFileSync(file, JSON.stringify(next, null, 2) + "\n", "utf8");
      corpusWrites++;
    }
    continue;
  }
  const next = corpusFile(work);
  const current = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
  if (!current || !same(current, next)) {
    if (current) backupFile(file, `corpus-${work.slug}`, stamp);
    fs.writeFileSync(file, JSON.stringify(next, null, 2) + "\n", "utf8");
    corpusWrites++;
  }
}
console.log(`corpus: ${corpusWrites} file(s) written under ${BOOKS_DIR}`);

// --- books.json ---
fs.writeFileSync(BOOKS_JSON, JSON.stringify(bookPlan.next, null, 2), "utf8");
console.log(`books.json: ${bookPlan.next.length} books`);

// --- catalogue.mjs and catalogue-meta.mjs ---
fs.writeFileSync(CAT_PATH, catalogueModule(plan.nextCatalogue), "utf8");
fs.writeFileSync(META_PATH, metaModule(plan.nextDates), "utf8");
console.log(`catalogue.mjs: ${plan.nextCatalogue.length} works`);

// --- reports ---
writeReports();
console.log("wrote docs/marvell-catalogue-onboarding.json and .md");

// --- post-import check (generated pages are checked later by --verify) ---
const post = await verifyInstalled({ includePages: false });
if (post.length) {
  console.error("Post-import verification failed:\n" + post.slice(0, 30).join("\n"));
  process.exit(1);
}
console.log("post-import verification: corpus, catalogue, dates and books.json match the manifest. Run build-reader then --verify for page checks.");
