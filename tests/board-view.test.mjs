import test from "node:test";
import assert from "node:assert/strict";
import { boardPage, boardThreadPage } from "../lib/board-view.mjs";

const section = { id: "section-1", name: "AP Lit" };
const prompt = {
  id: "prompt-1",
  body: "What does the ending change?",
  account_id: "teacher-1",
  answerCount: 1,
  commentCount: 0,
  score: 0,
  created_at: "2026-12-09T00:00:00Z",
  locked: true,
  answers: [{ id: "answer-1", account_id: "reader-1", penName: "Reader One", body: "It changes the frame.", score: 0, comments: [], created_at: "2026-12-09T00:00:00Z" }],
};

test("locked thread renders no answer or reply composer", () => {
  const html = boardThreadPage({ section, prompt, account: { id: "reader-1", role: "pupil" } });
  assert.match(html, /This thread is locked/);
  assert.doesNotMatch(html, /action="\/board-answer"/);
  assert.doesNotMatch(html, /action="\/board-comment"/);
  assert.match(html, /It changes the frame/);
});

test("teacher board report panel renders report reasons", () => {
  const html = boardPage({
    section,
    prompts: [{ ...prompt, locked: false }],
    account: { id: "teacher-1", role: "teacher" },
    reports: [{ at: "2026-12-09T00:00:00Z", meta: { reason: "reader concern", prompt: "prompt-1", tag: "board_answer" } }],
  });
  assert.match(html, /reports · 1/);
  assert.match(html, /reader concern/);
  assert.match(html, /Lock thread/);
});
