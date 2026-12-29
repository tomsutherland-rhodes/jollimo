#!/usr/bin/env node
// Import the teacher's Q2 exam story glosses into Jollimo's public ESL
// glossary. The nine question-paper-only entries are not inserted: the public
// resource page (/q2-exam-words) renders the whole sheet, including those.
//
// Modes:
//   node scripts/import-q2-exam-words.mjs            validate + show counts (no database)
//   node scripts/import-q2-exam-words.mjs --apply    create/update the 26 public story glosses
//   node scripts/import-q2-exam-words.mjs --verify   read-only check against the production glossary
//
// --apply and --verify need SUPABASE_DB_URL in the environment. No secret is
// stored in this repository. Glosses are public (section_id null), attributed
// to the teacher account resolved from the source pack (Tom, steward teacher).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_PATH = path.join(ROOT, "docs", "q2-exam-words-source.json");
const STORIES_PATH = path.join(ROOT, "docs", "class-stories-source.json");
const REPORT_PATH = path.join(ROOT, "docs", "q2-exam-words-onboarding.json");
const APPLY = process.argv.includes("--apply");
const VERIFY = process.argv.includes("--verify");
if (APPLY && VERIFY) throw new Error("Use either --apply or --verify, not both.");

// Fixed namespace for deterministic definition ids. Re-running the import
// updates the same rows; it never creates duplicate glosses.
const NAMESPACE = "d5f2d6a7-3b4c-4e21-9a7f-1c2b3d4e5f60";
const source = JSON.parse(fs.readFileSync(SOURCE_PATH, "utf8"));
const classStories = JSON.parse(fs.readFileSync(STORIES_PATH, "utf8"));
const normalize = (value) => String(value || "").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();
const sha1 = (value) => crypto.createHash("sha1").update(value, "utf8").digest();

function uuidv5(name) {
  const namespace = Buffer.from(NAMESPACE.replace(/-/g, ""), "hex");
  const bytes = sha1(Buffer.concat([namespace, Buffer.from(String(name), "utf8")])).subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function buildPlan() {
  const errors = [];
  const sections = Array.isArray(source.sections) ? source.sections : [];
  const expected = [
    { id: "the-story-of-an-hour", count: 9, book: "the-story-of-an-hour" },
    { id: "the-open-window", count: 9, book: "the-open-window" },
    { id: "a-haunted-house", count: 8, book: "a-haunted-house" },
    { id: "the-questions-and-instructions", count: 9, book: null },
  ];
  if (sections.length !== expected.length) errors.push(`expected ${expected.length} sections, found ${sections.length}`);
  const storyBySlug = new Map(classStories.works.map((work) => [work.slug, work]));
  const seen = new Set();
  const rows = [];
  const storySections = [];
  const questionPaperOnly = [];
  sections.forEach((section, index) => {
    const want = expected[index];
    if (!want) return;
    if (section.id !== want.id) errors.push(`section ${index + 1}: expected id ${want.id}, found ${section.id}`);
    if (!Array.isArray(section.entries)) { errors.push(`${section.id}: missing entries`); return; }
    if (section.entries.length !== want.count) errors.push(`${section.id}: expected ${want.count} entries, found ${section.entries.length}`);
    if (section.book !== want.book) errors.push(`${section.id}: expected book ${want.book}, found ${section.book}`);
    if (want.book) {
      const story = storyBySlug.get(want.book);
      if (!story) { errors.push(`${section.id}: no canonical class-story text for ${want.book}`); return; }
      if (String(section.chapter) !== "1") errors.push(`${section.id}: story chapter must be 1`);
      if (section.unit !== story.title) errors.push(`${section.id}: unit ${section.unit} does not match ${story.title}`);
      storySections.push(section);
    } else if (section.book !== null) {
      errors.push(`${section.id}: question-paper-only section must have book null`);
    }
    for (const entry of section.entries) {
      const label = `${section.id} / ${entry.headword || "(no headword)"}`;
      for (const field of ["headword", "meaning", "quote"]) {
        if (typeof entry[field] !== "string" || !entry[field].trim()) errors.push(`${label}: missing ${field}`);
      }
      if (!entry.headword || !entry.meaning || !entry.quote) continue;
      const key = normalize(entry.headword);
      if (seen.has(key)) errors.push(`${label}: duplicate headword`);
      seen.add(key);
      if (entry.headword.length > 60) errors.push(`${label}: headword exceeds 60 characters`);
      if (entry.meaning.length > 300) errors.push(`${label}: meaning exceeds 300 characters`);
      if (entry.quote.length > 240) errors.push(`${label}: quote exceeds 240 characters`);
      if (want.book) {
        const story = storyBySlug.get(want.book);
        if (story) {
          const text = normalize(story.text);
          if (!text.includes(normalize(entry.quote))) errors.push(`${label}: quote is not in the canonical story text`);
          if (!text.includes(normalize(entry.headword))) errors.push(`${label}: headword is not in the canonical story text`);
        }
        const id = uuidv5(`${want.book}:${section.chapter}:${entry.headword.toLowerCase()}`);
        rows.push({
          id,
          book: want.book,
          chapter: String(section.chapter),
          unit: section.unit,
          word: entry.headword,
          language: "en",
          cefr: "C1",
          body: entry.meaning,
          example: "",
          quote: entry.quote,
          active: true,
          section_id: null,
        });
      } else {
        questionPaperOnly.push({ headword: entry.headword, meaning: entry.meaning, quote: entry.quote });
      }
    }
  });
  if (source.count !== 35) errors.push(`source count must be 35, found ${source.count}`);
  if (rows.length + questionPaperOnly.length !== source.count) errors.push(`entries total ${rows.length + questionPaperOnly.length}, expected ${source.count}`);
  if (rows.length !== 26) errors.push(`expected 26 story glosses, found ${rows.length}`);
  if (questionPaperOnly.length !== 9) errors.push(`expected 9 question-paper-only entries, found ${questionPaperOnly.length}`);
  if (!source.teacher || source.teacher.penName !== "Tom" || source.teacher.role !== "teacher") errors.push("teacher attribution must be Tom (teacher)");
  if (!Array.isArray(source.sections) || source.sections.filter((section) => !section.book).length !== 1) errors.push("expected exactly one question-paper-only section");
  return { errors, rows, storySections, questionPaperOnly };
}

function rowMatches(dbRow, expected, teacherId) {
  return dbRow.id === expected.id
    && dbRow.book === expected.book
    && dbRow.chapter === expected.chapter
    && dbRow.unit === expected.unit
    && dbRow.word === expected.word
    && dbRow.language === expected.language
    && dbRow.cefr === expected.cefr
    && dbRow.body === expected.body
    && dbRow.example === expected.example
    && dbRow.quote === expected.quote
    && dbRow.active === true
    && dbRow.section_id === null
    && dbRow.account_id === teacherId;
}

async function main() {
  const { errors, rows, questionPaperOnly } = buildPlan();
  if (errors.length) {
    console.error("source pack is invalid:");
    for (const error of errors) console.error("  " + error);
    process.exit(1);
  }
  if (!APPLY && !VERIFY) {
    console.log(JSON.stringify({
      valid: true,
      mode: "validate",
      totalEntries: source.count,
      storyGlosses: rows.length,
      questionPaperOnly: questionPaperOnly.length,
      teacher: source.teacher,
      books: [...new Set(rows.map((row) => row.book))],
      visibility: "public (section_id null)",
      note: "Run with --apply and SUPABASE_DB_URL to write the 26 story glosses; the 9 question-paper-only entries are rendered by /q2-exam-words.",
    }, null, 2));
    process.exit(0);
  }
  const databaseUrl = process.env.SUPABASE_DB_URL;
  if (!databaseUrl) throw new Error("Set SUPABASE_DB_URL before using --apply or --verify.");
  const { Client } = await import("pg");
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const teacherResult = await client.query("select id::text as id from door.accounts where role = 'teacher' and provenance = 'steward' and pen_name = $1", [source.teacher.penName]);
    if (teacherResult.rowCount !== 1) throw new Error(`expected exactly one steward teacher named ${source.teacher.penName}, found ${teacherResult.rowCount}`);
    const teacherId = teacherResult.rows[0].id;
    const ids = rows.map((row) => row.id);
    const existingResult = await client.query("select id::text as id, book, chapter, unit, word, language, cefr, body, example, quote, active, section_id::text as section_id, account_id::text as account_id from door.definitions where id = any($1::uuid[])", [ids]);
    const byId = new Map(existingResult.rows.map((row) => [row.id, row]));
    const beforeForBooks = await client.query("select id::text as id, book, chapter, word, account_id::text as account_id from door.definitions where book = any($1::text[]) order by book, word", [[...new Set(rows.map((row) => row.book))]]);
    const actions = rows.map((row) => {
      const current = byId.get(row.id);
      if (!current) return { row, action: "insert" };
      if (current.account_id !== null && current.account_id !== teacherId) throw new Error(`definition ${row.id} belongs to another account; refusing to overwrite`);
      return { row, action: rowMatches(current, row, teacherId) ? "unchanged" : "update" };
    });
    const toWrite = actions.filter((item) => item.action !== "unchanged");
    if (VERIFY) {
      const mismatches = actions.filter((item) => item.action !== "unchanged").map((item) => ({ id: item.row.id, book: item.row.book, word: item.row.word, action: item.action }));
      const ok = mismatches.length === 0;
      console.log(JSON.stringify({ ok, mode: "verify", teacher: source.teacher.penName, publicStoryGlosses: rows.length, matched: rows.length - mismatches.length, mismatches, questionPaperOnly: questionPaperOnly.length, books: [...new Set(rows.map((row) => row.book))] }, null, 2));
      if (!ok) process.exitCode = 1;
      return;
    }
    await client.query("begin");
    for (const { row } of toWrite) {
      await client.query(
        `insert into door.definitions (id, book, chapter, unit, word, language, cefr, body, example, quote, account_id, section_id, active)
         values ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::uuid, $12::uuid, true)
         on conflict (id) do update set
           book = excluded.book, chapter = excluded.chapter, unit = excluded.unit, word = excluded.word,
           language = excluded.language, cefr = excluded.cefr, body = excluded.body, example = excluded.example,
           quote = excluded.quote, account_id = excluded.account_id, section_id = excluded.section_id, active = true`,
        [row.id, row.book, row.chapter, row.unit, row.word, row.language, row.cefr, row.body, row.example, row.quote, teacherId, null],
      );
    }
    await client.query("commit");
    const after = await client.query("select id::text as id, book, chapter, unit, word, language, cefr, body, example, quote, active, section_id::text as section_id, account_id::text as account_id from door.definitions where id = any($1::uuid[])", [ids]);
    const afterById = new Map(after.rows.map((row) => [row.id, row]));
    const mismatches = rows.filter((row) => !afterById.has(row.id) || !rowMatches(afterById.get(row.id), row, teacherId));
    if (mismatches.length) throw new Error(`post-import verification failed for ${mismatches.length} row(s)`);
    const report = {
      generatedAt: new Date().toISOString(),
      sourcePack: "docs/q2-exam-words-source.json",
      action: "import the teacher's Q2 exam story glosses into the public ESL glossary",
      teacher: source.teacher,
      visibility: "public for all readers (section_id null)",
      counts: { totalEntries: source.count, storyGlosses: rows.length, questionPaperOnly: questionPaperOnly.length },
      actions: { insert: actions.filter((item) => item.action === "insert").length, update: actions.filter((item) => item.action === "update").length, unchanged: actions.filter((item) => item.action === "unchanged").length },
      definitionsBeforeForTheseBooks: beforeForBooks.rows,
      rows: actions.map(({ row, action }) => ({ id: row.id, book: row.book, chapter: row.chapter, word: row.word, action })),
      questionPaperOnly,
      note: "The nine question-paper-only entries are not glossary rows: they have no Jollimo book/story to attach to and are rendered by the public /q2-exam-words page.",
      verified: mismatches.length === 0,
    };
    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");
    console.log(JSON.stringify({ ok: true, mode: "apply", inserted: report.actions.insert, updated: report.actions.update, unchanged: report.actions.unchanged, rows: report.rows, questionPaperOnly: report.counts.questionPaperOnly, report: "docs/q2-exam-words-onboarding.json" }, null, 2));
  } catch (error) {
    try { await client.query("rollback"); } catch {}
    throw error;
  } finally {
    await client.end();
  }
}

await main();
