// DISCOURSE SURFACES — a question, a working note, a conversation.
// Not a submission queue. Nothing here is graded or called homework.

const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const words = (text) => String(text || "").split(/\s+/).filter(Boolean).length;
const when = (iso) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
const n = (count, singular, plural = `${singular}s`) => `${count} ${count === 1 ? singular : plural}`;

export function discoursePage({ role, prompts = [], chosen = null, sections = [], statuses = new Map(), counts = new Map() }) {
  const isSteward = role === "teacher" || role === "operator";
  const classLabel = chosen?.name || (isSteward ? "your classes" : "your reading group");
  const totals = [...counts.values()].reduce((acc, value) => {
    acc.replies += value.all || 0;
    acc.done += value.done || 0;
    return acc;
  }, { replies: 0, done: 0 });

  const items = prompts.map((prompt, index) => {
    const status = statuses.get(prompt.id);
    const done = counts.get(prompt.id)?.done || 0;
    const all = counts.get(prompt.id)?.all || 0;
    return `<li class="discourse-question">
      <p class="discourse-question-number">${String(index + 1).padStart(2, "0")}</p>
      <div class="discourse-question-main">
        <p class="discourse-question-meta">${esc(when(prompt.created_at))}${isSteward ? ` · ${n(all, "reply", "replies")} · ${done} done` : ""}</p>
        <h3><a href="/discourse/open?id=${esc(prompt.id)}">${esc(prompt.body)}</a></h3>
        <div class="discourse-question-foot">
          ${!isSteward ? `<span class="discourse-status ${status === "done" ? "is-done" : ""}">${status === "done" ? "Done" : "Open · optional"}</span>` : `<span class="discourse-status">${done}/${all || 0} finished</span>`}
          <a class="discourse-enter" href="/discourse/open?id=${esc(prompt.id)}">Enter the conversation <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </li>`;
  }).join("");

  return `  <header class="top discourse-top"><span><a href="${isSteward ? "/console" : "/"}">${isSteward ? "Console" : "The shelf"}</a></span><span class="discourse-top-note">${esc(classLabel)}</span></header>
  <main class="discourse-room">
    <header class="discourse-masthead">
      <p class="discourse-kicker">Discourse · ${esc(classLabel)}</p>
      <div class="discourse-title-row">
        <h1>${isSteward ? "Open a conversation." : "Join the conversation."}</h1>
        <span class="discourse-quote-mark" aria-hidden="true">“</span>
      </div>
      <p class="discourse-lede">${isSteward ? "A question worth staying with. Readers answer at length, in their own time; they mark it done when they are satisfied." : "A question from your steward. Write at length, save a working note, and mark it done when it feels finished. Nothing here is graded."}</p>
      <div class="discourse-stats">
        <span><strong>${prompts.length}</strong> ${prompts.length === 1 ? "question" : "questions"} open</span>
        <span><strong>${totals.replies}</strong> ${totals.replies === 1 ? "working note" : "working notes"}</span>
        <span><strong>${totals.done}</strong> marked done</span>
        <span class="discourse-privacy">Private to the reader and steward · never graded</span>
      </div>
    </header>

    ${isSteward ? `<section class="discourse-compose-card">
      <p class="discourse-kicker">Open a question</p>
      <h2>A question worth staying with.</h2>
      <form method="post" action="/discourse-create" class="discourse-create">
        <label class="discourse-field"><span>Class</span><select name="section">${sections.map((section) => `<option value="${esc(section.id)}"${section.id === chosen?.id ? " selected" : ""}>${esc(section.name)}</option>`).join("")}</select></label>
        <label class="discourse-field"><span>Opening question</span><textarea name="question" rows="4" maxlength="1200" required placeholder="What does Shelley make the reader responsible for?"></textarea></label>
        <div class="discourse-create-foot"><span class="discourse-hint">A discourse begins with an invitation, not a blank page.</span><button class="act" type="submit">Open the conversation</button></div>
      </form>
    </section>` : ""}

    <section class="discourse-room-list">
      <div class="discourse-section-head"><h2>${isSteward ? "Open conversations" : "Open for you"}</h2><span>${String(prompts.length).padStart(2, "0")}</span></div>
      ${items ? `<ol class="discourse-list">${items}</ol>` : `<div class="discourse-empty">
        <span class="discourse-empty-quote" aria-hidden="true">“</span>
        <p class="discourse-kicker">The room is quiet</p>
        <h3>No question is open yet.</h3>
        <p>${isSteward ? "Open one when the reading has a question worth carrying into the room." : "Your steward will open one here. Until then, follow the reading and keep a note of what catches your eye."}</p>
        <a href="${isSteward ? "/console" : "/"}" class="discourse-empty-link">${isSteward ? "Back to the console" : "Back to the shelf"} <span aria-hidden="true">→</span></a>
      </div>`}
    </section>
  </main>`;
}

export function discourseThreadPage({ prompt, response, isSteward, responses = [], people = new Map() }) {
  const meta = `${esc(when(prompt.created_at))} · ${isSteward ? n(responses.length, "reply", "replies") : "a question from your steward"}`;
  return `<header class="top discourse-top"><span><a href="/discourse?section=${encodeURIComponent(String(prompt.unit || "").split("::")[1] || "")}">All discourses</a></span><span class="discourse-top-note">${isSteward ? "Steward view" : "Private working note"}</span></header>
  <main class="discourse-room discourse-thread">
    <header class="discourse-masthead discourse-thread-head">
      <p class="discourse-kicker">Discourse · ${meta}</p>
      <div class="discourse-title-row"><h1>${esc(prompt.body)}</h1><span class="discourse-quote-mark" aria-hidden="true">“</span></div>
      <p class="discourse-lede">${isSteward ? "Only you and each reader can read a reply. Nothing here is graded." : "A question, not a test. Write at length, save a working note, and mark it done when it feels finished."}</p>
    </header>

    ${isSteward ? `<section class="discourse-responses">
      <div class="discourse-section-head"><h2>Working notes</h2><span>${String(responses.length).padStart(2, "0")}</span></div>
      ${responses.length ? responses.map((row, index) => `<article class="discourse-reply-card">
        <div class="discourse-reply-number">${String(index + 1).padStart(2, "0")}</div>
        <div>
          <p class="discourse-reply-head">${esc(people.get(row.account_id) || "a reader")}</p>
          <p class="discourse-reply-meta">${row.tag === "discourse_done" ? "done" : "still working"} · ${n(words(row.body), "word")}</p>
          <div class="discourse-read">${esc(row.body).replace(/\n/g, "<br>")}</div>
        </div>
      </article>`).join("") : `<div class="discourse-empty compact"><p class="discourse-kicker">No notes yet</p><h3>The page is still blank.</h3><p>Readers answer in their own time. There is nothing to chase here.</p></div>`}
    </section>` : `<section class="discourse-writing-card">
      <div class="discourse-writing-head"><div><p class="discourse-kicker">Your working note</p><h2>Stay with the question.</h2></div><span class="discourse-wordmark">${String(words(response?.body || 0)).padStart(2, "0")}<small>words</small></span></div>
      <form method="post" action="/discourse-save" class="discourse-editor" data-discourse-form data-prompt="${esc(prompt.id)}" data-status="${response?.tag === "discourse_done" ? "done" : "working"}">
        <input type="hidden" name="prompt" value="${esc(prompt.id)}">
        <textarea name="body" rows="18" maxlength="30000" spellcheck="true" required placeholder="Start with a thought. Follow it. You can save and come back.">${esc(response?.body || "")}</textarea>
        <div class="discourse-tools"><span data-count>${n(words(response?.body || 0), "word")}</span><span data-save-status>${response ? (response.tag === "discourse_done" ? "done · saved" : "working · saved") : "nothing saved yet"}</span></div>
        <div class="discourse-actions"><button class="ghost" type="submit" name="status" value="working">Save working note</button><button class="act" type="submit" name="status" value="done">Mark done</button></div>
      </form>
      <p class="discourse-footnote">No grade. No audience beyond your steward. Save as often as you need.</p>
    </section>`}
  </main>
  <script src="/discourse.js" defer></script>`;
}
