import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parsePasteOrigin, pasteCue, pasteCueHtml } from "../lib/paste-origin.mjs";
import { boardThreadPage } from "../lib/board-view.mjs";
import { threadView } from "../lib/thread-view.mjs";
import { messagesPage, operatorMessagesPage } from "../lib/messages-view.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();

test("paste-origin metadata is counts and timestamps only, clamped, with no clipboard text", () => {
  const meta = parsePasteOrigin({
    paste_count: "2",
    paste_chars: "184",
    typed_after_paste_chars: "12",
    deleted_after_paste_chars: "3",
    first_paste_at: ago(5),
    last_paste_at: ago(4),
  });
  assert.deepEqual(Object.keys(meta).sort(), ["deletedAfterPasteChars", "firstPasteAt", "lastPasteAt", "pasteChars", "pasteCount", "typedAfterPasteChars", "version"]);
  assert.equal(meta.pasteCount, 2);
  assert.equal(meta.pasteChars, 184);
  assert.equal(meta.typedAfterPasteChars, 12);
  assert.equal(meta.deletedAfterPasteChars, 3);
  assert.equal(parsePasteOrigin({}), null);
  assert.equal(parsePasteOrigin({ body: "no signal fields" }), null);
  assert.equal(parsePasteOrigin({ paste_count: 0, paste_chars: 12 }).pasteCount, 1, "pasted characters imply at least one paste");
  assert.equal(parsePasteOrigin({ paste_count: 999, paste_chars: 999999 }).pasteChars, 50000);
  assert.equal(parsePasteOrigin({ paste_count: 1, paste_chars: 5, last_paste_at: "not a date" }).lastPasteAt, null);
  assert.equal(parsePasteOrigin({ paste_count: 1, paste_chars: 5, first_paste_at: new Date(Date.now() + 3 * 86400000).toISOString() }).firstPasteAt, null);
  const legacy = parsePasteOrigin({ pasted: "15" });
  assert.equal(legacy.legacy, true);
  assert.equal(legacy.pasteChars, 15);
  assert.equal(pasteCue(legacy).text, "15 chars reported as pasted");
  assert.equal(parsePasteOrigin({ pasted: "0" }), null);
});

test("the teacher paste cue is neutral and explains what was recorded", () => {
  const meta = parsePasteOrigin({
    paste_count: "2",
    paste_chars: "184",
    typed_after_paste_chars: "12",
    deleted_after_paste_chars: "3",
    first_paste_at: ago(5),
    last_paste_at: ago(4),
  });
  const cue = pasteCue(meta);
  assert.equal(cue.label, "Paste signal");
  assert.match(cue.text, /184 chars pasted in 2 pastes/);
  assert.match(cue.text, /12 typed after/);
  assert.match(cue.text, /3 deleted after/);
  assert.match(cue.detail, /Client-reported from the composer/);
  assert.match(cue.detail, /last paste/);
  assert.match(cue.detail, /clipboard contents are not recorded/);
  assert.equal(pasteCue({ pasteCount: 0, pasteChars: 0 }), null);
  const html = pasteCueHtml({ label: "Paste <signal>", text: "a&b", detail: "\"detail\"" });
  assert.match(html, /class="paste-cue"/);
  assert.match(html, /Paste &lt;signal&gt;/);
  assert.match(html, /a&amp;b/);
  assert.match(html, /title="&quot;detail&quot;"/);
  assert.equal(pasteCueHtml(null), "");
});

test("annotation and comment forms and the note store carry the paste-origin wiring", () => {
  const files = [
    "rebuild-src/src/pages/book/[slug]/[chapter].astro",
    "lib/board-view.mjs",
    "lib/thread-view.mjs",
    "lib/reader-view.mjs",
    "lib/handout-view.mjs",
  ];
  for (const file of files) assert.match(readFileSync(join(ROOT, file), "utf8"), /data-paste-origin/, `${file} must opt its comment/annotation form into paste capture`);
  const reader = readFileSync(join(ROOT, "rebuild-src", "public", "paste-origin.js"), "utf8");
  assert.match(reader, /clipboardData\.getData\("text\/plain"\)/);
  assert.match(reader, /state\.pasteChars \+= chars/);
  assert.doesNotMatch(reader, /clipboardText|localStorage|sessionStorage/, "clipboard text must not be retained or persisted");
  const migration = readFileSync(join(ROOT, "scripts", "migrations", "2026-12-29-note-paste-meta.sql"), "utf8");
  assert.match(migration, /add column if not exists paste_meta jsonb/i);
  const board = readFileSync(join(ROOT, "lib", "board.mjs"), "utf8");
  assert.match(board, /paste_meta: pasteMeta/);
  const field = readFileSync(join(ROOT, "lib", "field-game.mjs"), "utf8");
  assert.match(field, /paste_meta: pasteMeta/);
});

test("the class board paste cue is rendered for teachers and withheld from pupils", () => {
  const cue = { label: "Paste signal", text: "184 chars pasted in 1 paste", detail: "Client-reported" };
  const prompt = {
    id: "prompt-1", body: "Question", account_id: "teacher-1", score: 0, myVote: 0,
    unit: "book::section::The Story of an Hour", locked: false,
    answers: [{
      id: "answer-1", account_id: "pupil-1", penName: "A Reader", body: "An answer", created_at: new Date().toISOString(),
      score: 0, myVote: 0, pasteCue: cue,
      comments: [{ id: "comment-1", account_id: "pupil-2", penName: "Another Reader", body: "A comment", created_at: new Date().toISOString(), score: 0, myVote: 0, pasteCue: cue }],
    }],
  };
  const base = { section: { id: "section-1", name: "HS English" }, prompt, notice: "", error: "" };
  const teacher = boardThreadPage({ ...base, account: { id: "teacher-1", role: "teacher" } });
  const pupil = boardThreadPage({ ...base, account: { id: "pupil-1", role: "pupil" } });
  assert.match(teacher, /Paste signal/);
  assert.doesNotMatch(pupil, /Paste signal/);
});

test("the thread room renders its back link and the paste cue", () => {
  const cue = { label: "Paste signal", text: "184 chars pasted in 1 paste", detail: "Client-reported" };
  const root = {
    id: "root-1", rootId: "root-1", depth: 0, accountId: "pupil-1", role: "pupil", penName: "A Reader",
    body: "A root annotation", quote: "The quoted words", created: new Date().toISOString(), descendants: 1, pasteCue: cue,
    children: [{
      id: "reply-1", rootId: "root-1", parentId: "root-1", depth: 1, accountId: "pupil-2", role: "pupil", penName: "Another Reader",
      body: "A reply", created: new Date().toISOString(), children: [],
    }],
  };
  const html = threadView({ root, votes: [], heat: { level: 0 }, unit: "the-story-of-an-hour::1::The Story of an Hour", selected: root, canReply: true });
  assert.match(html, /href="\/the-story-of-an-hour\/"/);
  assert.match(html, /Paste signal/);
});

test("the thread back link rejects reflected HTML and off-site or protocol-relative targets", () => {
  const root = {
    id: "root-1", rootId: "root-1", depth: 0, accountId: "pupil-1", role: "pupil", penName: "A Reader",
    body: "Root", quote: "Quote", created: new Date().toISOString(), descendants: 0, children: [],
  };
  // Quotes in a local path are safely percent-encoded by URL parsing; no raw HTML survives.
  const quoted = threadView({ root, votes: [], heat: { level: 0 }, unit: "the-story-of-an-hour::1::The Story of an Hour", selected: root, canReply: true, back: '/x"><img src=x onerror=alert(1)>' });
  assert.doesNotMatch(quoted, /<img src=x/);
  for (const back of ["//evil.example/path", "/\\evil.example", "javascript:alert(1)", "/thread?id=1"]) {
    const html = threadView({ root, votes: [], heat: { level: 0 }, unit: "the-story-of-an-hour::1::The Story of an Hour", selected: root, canReply: true, back });
    assert.doesNotMatch(html, /href="(?:javascript:|\/\/|\\\\)/i, `unsafe scheme for ${back}`);
    assert.match(html, /href="\/the-story-of-an-hour\/"/);
  }
  const safe = threadView({ root, votes: [], heat: { level: 0 }, unit: "the-story-of-an-hour::1::The Story of an Hour", selected: root, canReply: true, back: "/library?filter=read" });
  assert.match(safe, /href="\/library\?filter=read"/);
});

test("private messages carry paste metadata and show the cue only to the teacher/operator", () => {
  const pasteMeta = parsePasteOrigin({
    paste_count: "1",
    paste_chars: "42",
    typed_after_paste_chars: "7",
    first_paste_at: ago(2),
    last_paste_at: ago(2),
  });
  const person = { accountId: "pupil-1", sectionId: "section-1", name: "A Reader", sectionName: "HS English" };
  const message = { id: "msg-1", sender_id: "pupil-1", body: "A private message", created_at: ago(1), paste_meta: pasteMeta, held: false };
  const selected = { person, readerId: "pupil-1", stewardId: "teacher-1", sectionId: "section-1", latestByPerson: new Map(), unreadByPerson: new Map() };
  const teacher = messagesPage({ account: { id: "teacher-1", role: "teacher" }, people: [person], selected, messages: [message] });
  const pupil = messagesPage({ account: { id: "pupil-1", role: "pupil" }, people: [person], selected: { ...selected, readerId: "pupil-1" }, messages: [message] });
  assert.match(teacher, /data-paste-origin/);
  assert.match(teacher, /42 chars pasted in 1 paste/);
  assert.match(teacher, /7 typed after/);
  assert.doesNotMatch(pupil, /Paste signal/);
  assert.match(pupil, /data-paste-origin/, "the pupil's own composer still captures paste metadata");
  const operator = operatorMessagesPage({ threads: [{ ...selected, readerName: "A Reader", stewardName: "Teacher", messages: [message] }], selected: { ...selected, readerName: "A Reader", stewardName: "Teacher", messages: [message] } });
  assert.match(operator, /42 chars pasted in 1 paste/);
  const migration = readFileSync(join(ROOT, "scripts", "migrations", "2026-12-30-message-paste-meta.sql"), "utf8");
  assert.match(migration, /messages add column if not exists paste_meta jsonb/i);
  assert.match(readFileSync(join(ROOT, "lib", "messages.mjs"), "utf8"), /paste_meta: pasteMeta/);
  assert.match(readFileSync(join(ROOT, "lib", "gateway.mjs"), "utf8"), /pasteMeta: parsePasteOrigin\(form\)/);
});
