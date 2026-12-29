import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Q2_EXAM_WORDS } from "../lib/q2-exam-words.mjs";
import { q2ExamWordsView } from "../lib/q2-exam-words-view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const source = JSON.parse(readFileSync(join(ROOT, "docs", "q2-exam-words-source.json"), "utf8"));
const classStories = JSON.parse(readFileSync(join(ROOT, "docs", "class-stories-source.json"), "utf8"));
const storiesBySlug = new Map(classStories.works.map((work) => [work.slug, work]));
const norm = (value) => String(value || "").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));

test("the Q2 exam sheet has four sections and the teacher's thirty-five entries", () => {
  assert.equal(source.count, 35);
  assert.deepEqual(source.sections.map((section) => [section.id, section.entries.length]), [
    ["the-story-of-an-hour", 9],
    ["the-open-window", 9],
    ["a-haunted-house", 8],
    ["the-questions-and-instructions", 9],
  ]);
  assert.equal(source.sections.reduce((sum, section) => sum + section.entries.length, 0), 35);
  assert.deepEqual(source.teacher, { penName: "Tom", role: "teacher" });
  assert.match(source.title, /^Q2 EXAM/);
  assert.match(source.footer, /thirty-five of thirty-five/);
  assert.match(source.footer, /Nothing on this page is taken from the marking\.$/);
  assert.deepEqual(Q2_EXAM_WORDS, source, "the runtime data module must match the tracked source pack");
});

test("all 26 story entries are anchored to one story and quote the canonical text", () => {
  const seen = new Set();
  for (const section of source.sections) {
    const story = section.book ? storiesBySlug.get(section.book) : null;
    if (section.book) {
      assert.ok(story, `${section.id}: missing canonical story`);
      assert.equal(section.chapter, "1");
      assert.equal(section.unit, story.title);
      const text = norm(story.text);
      for (const entry of section.entries) {
        assert.ok(text.includes(norm(entry.quote)), `${section.id} / ${entry.headword}: quote not found in the canonical story`);
        assert.ok(text.includes(norm(entry.headword)), `${section.id} / ${entry.headword}: headword not found in the canonical story`);
      }
    } else {
      assert.equal(section.book, null);
      assert.equal(section.chapter, null);
      assert.equal(section.unit, null);
      assert.equal(section.context, "QUESTION PAPER ONLY");
    }
    for (const entry of section.entries) {
      const key = norm(entry.headword);
      assert.equal(seen.has(key), false, `duplicate headword: ${entry.headword}`);
      seen.add(key);
      assert.ok(entry.meaning.trim());
      assert.ok(entry.quote.trim());
    }
  }
  assert.equal(seen.size, 35);
});

test("the public vocabulary page renders all thirty-five entries with teacher attribution and story links", () => {
  const html = q2ExamWordsView();
  assert.match(html, /<div class="q2-words-topline">\s*<p class="k">From Tom, teacher<\/p>\s*<span class="profile-tools q2-words-tools"><\/span>\s*<\/div>/, "the site Alerts control must mount in its own header slot, not under the teacher introduction");
  assert.ok(html.includes(esc(source.title)));
  assert.ok(html.includes(esc(source.intro)));
  assert.ok(html.includes(esc(source.footer)));
  assert.equal((html.match(/class="q2-word-row"/g) || []).length, 35);
  for (const [index, section] of source.sections.entries()) {
    assert.ok(html.includes(`id="${section.id}"`), `${section.id}: section missing`);
    assert.ok(html.includes(`q2-section-${index}`));
    assert.ok(html.includes(esc(section.title)));
    assert.ok(html.includes(esc(section.context)));
    if (section.book) {
      assert.ok(html.includes(`href="/book/${section.book}/${section.chapter}/"`), `${section.id}: story link`);
    }
    for (const entry of section.entries) {
      assert.ok(html.includes(esc(entry.headword)), `${entry.headword}: headword missing`);
      assert.ok(html.includes(esc(entry.meaning)), `${entry.headword}: meaning missing`);
      assert.ok(html.includes(esc(entry.quote)), `${entry.headword}: quote missing`);
    }
  }
  const bookLinks = [...html.matchAll(/href="(\/book\/[^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(bookLinks, source.sections.filter((section) => section.book).map((section) => `/book/${section.book}/${section.chapter}/`), "only the three story sections link to stories; the question-paper-only section must not");
});

test("the glossary importer validates the sheet and balances story glosses against question-paper-only terms", () => {
  const output = execFileSync(process.execPath, ["scripts/import-q2-exam-words.mjs"], { cwd: ROOT, encoding: "utf8", timeout: 20000 });
  const plan = JSON.parse(output);
  assert.equal(plan.valid, true);
  assert.equal(plan.totalEntries, 35);
  assert.equal(plan.storyGlosses, 26);
  assert.equal(plan.questionPaperOnly, 9);
  assert.deepEqual(plan.books.sort(), ["a-haunted-house", "the-open-window", "the-story-of-an-hour"].sort());
  assert.equal(plan.visibility, "public (section_id null)");
});

test("the reader client supports whole-phrase glosses as well as single-word glosses", () => {
  const reader = readFileSync(join(ROOT, "rebuild-src", "public", "reader-app.js"), "utf8");
  assert.match(reader, /const phraseKeys = \[\.\.\.best\.keys\(\)\]\.filter\(\(key\) => \/\\s\/\.test\(key\)\)/);
  assert.match(reader, /const phraseTargets = new Map\(\)/);
  assert.match(reader, /parts\.every\(\(part, offset\) => keys\[at \+ offset\] === part\)/);
  assert.match(reader, /WordRegistry\.decorate\(target\.start \+ offset, \["has-gloss"\]/);
  assert.match(reader, /for \(const existing of node\.querySelectorAll\(":scope > \.interlinear-gloss"\)\) existing\.remove\(\)/, "a replayed attach must replace its gloss instead of stacking duplicates");
  assert.match(reader, /const positionGloss = \(gloss, node\) => \{/, "a long gloss must be clamped back inside a narrow viewport");
});
