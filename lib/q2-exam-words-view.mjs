// Public teacher vocabulary sheet for the Q2 exam. Data lives in
// lib/q2-exam-words.mjs, generated from docs/q2-exam-words-source.json.
import { Q2_EXAM_WORDS } from "./q2-exam-words.mjs";

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));

const CSS = `
.q2-words { max-width: 1040px; margin: 0 auto; padding: 0 0 26px; }
.q2-words .q2-words-head { margin: 8px 0 22px; padding: 0; }
.q2-words .q2-words-topline { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; margin: 0 0 8px; }
.q2-words .q2-words-tools { display: inline-flex; align-items: center; }
.q2-words .q2-words-head .k { margin: 0 0 8px; }
.q2-words .q2-words-topline .k { margin: 0; }
.q2-words .q2-words-head h1 { max-width: 21ch; margin: 0 0 14px; color: var(--ink, #1b1916); font-family: "Iowan Old Style", Palatino, "Book Antiqua", Georgia, serif; font-size: clamp(34px, 5vw, 58px); font-weight: 400; line-height: .98; letter-spacing: -.035em; overflow-wrap: anywhere; text-wrap: balance; }
.q2-words .q2-words-head .lede { max-width: 660px; margin: 0; color: var(--muted, #5f5a51); font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 16px; line-height: 1.55; }
.q2-words .q2-section { margin: 0 0 16px; padding: 22px 24px 24px; border: 1px solid var(--line, rgba(27, 23, 16, .14)); border-radius: 16px; }
.q2-words .q2-section-head { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: 10px 18px; }
.q2-words .q2-section-head .k { margin: 0 0 6px; color: var(--brass, #8a6226); }
.q2-words .q2-section-head h2 { margin: 0; color: var(--ink, #1b1916); font-family: "Iowan Old Style", Palatino, "Book Antiqua", Georgia, serif; font-size: clamp(24px, 2.6vw, 32px); font-weight: 400; line-height: 1.06; letter-spacing: -.02em; overflow-wrap: anywhere; }
.q2-words .q2-section-head .pill { flex: 0 0 auto; font-size: 11px; text-decoration: none; }
.q2-words .q2-word-list { margin: 10px 0 0; }
.q2-words .q2-word-row { display: grid; grid-template-columns: minmax(125px, .8fr) minmax(0, 1.2fr) minmax(0, 1.5fr); gap: 6px 22px; align-items: baseline; padding: 11px 0; border-top: 1px solid var(--line, rgba(27, 23, 16, .14)); }
.q2-words .q2-word-row dt { margin: 0; color: var(--ink, #1b1916); font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 15px; font-weight: 650; line-height: 1.4; overflow-wrap: anywhere; }
.q2-words .q2-word-row dd { margin: 0; color: var(--ink, #1b1916); font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 15px; line-height: 1.5; overflow-wrap: anywhere; }
.q2-words .q2-word-row .q2-word-quote { color: var(--muted, #5f5a51); font-family: "Iowan Old Style", Palatino, "Book Antiqua", Georgia, serif; font-style: italic; }
.q2-words .q2-words-note { max-width: 800px; margin: 24px 0 0; color: var(--muted, #5f5a51); font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 12.5px; line-height: 1.55; }
@media (max-width: 760px) {
  .q2-words .q2-words-head { margin-top: 2px; }
  .q2-words .q2-words-head h1 { max-width: none; font-size: clamp(32px, 9vw, 46px); }
  .q2-words .q2-section { padding: 18px 16px 20px; border-radius: 14px; }
  .q2-words .q2-section-head { align-items: flex-start; }
  .q2-words .q2-word-row { grid-template-columns: 1fr; gap: 2px; padding: 12px 0; }
  .q2-words .q2-word-row .q2-word-quote { margin-top: 2px; }
}
`;

export function q2ExamWordsView(data = Q2_EXAM_WORDS) {
  const teacherLine = `From ${data.teacher.penName}, ${data.teacher.role}`;
  const sections = data.sections.map((section, sectionIndex) => {
    const headingId = `q2-section-${sectionIndex}`;
    const story = section.book
      ? `<a class="pill" href="/book/${encodeURIComponent(section.book)}/${encodeURIComponent(section.chapter || "1")}/">Read the story →</a>`
      : "";
    const rows = section.entries.map((entry) => `<div class="q2-word-row">
        <dt class="q2-word-term">${esc(entry.headword)}</dt>
        <dd class="q2-word-meaning">${esc(entry.meaning)}</dd>
        <dd class="q2-word-quote">“${esc(entry.quote)}”</dd>
      </div>`).join("");
    return `<section class="card q2-section" id="${esc(section.id)}" aria-labelledby="${headingId}">
      <header class="q2-section-head">
        <div>
          <p class="k">${esc(section.context)}</p>
          <h2 id="${headingId}">${esc(section.title)}</h2>
        </div>
        ${story}
      </header>
      <dl class="q2-word-list">${rows}</dl>
    </section>`;
  }).join("");
  return `<style>${CSS}</style><article class="q2-words">
    <header class="head q2-words-head">
      <div class="q2-words-topline">
        <p class="k">${esc(teacherLine)}</p>
        <span class="profile-tools q2-words-tools"></span>
      </div>
      <h1>${esc(data.title)}</h1>
      <p class="lede">${esc(data.intro)}</p>
    </header>
    ${sections}
    <p class="q2-words-note">${esc(data.footer)}</p>
  </article>`;
}
