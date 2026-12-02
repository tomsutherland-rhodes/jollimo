// DISCOURSE SURFACES — a question, a working note, a conversation.
// Not a submission queue. Nothing here is graded or called homework.

const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const words = (text) => String(text || "").split(/\s+/).filter(Boolean).length;
const when = (iso) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export function discoursePage({ role, prompts = [], chosen = null, sections = [], statuses = new Map(), counts = new Map() }) {
  const isSteward = role === "teacher" || role === "operator";
  const items = prompts.map((prompt) => {
    const status = statuses.get(prompt.id);
    const done = counts.get(prompt.id)?.done || 0;
    const all = counts.get(prompt.id)?.all || 0;
    return `<li class="discourse-prompt-row">
      <p class="small">${esc(when(prompt.created_at))}${isSteward ? ` · ${all} ${all === 1 ? "reply" : "replies"} · ${done} done` : ""}</p>
      <p><a href="/discourse/open?id=${esc(prompt.id)}">${esc(prompt.body)}</a></p>
      ${!isSteward ? `<p class="small">${status === "done" ? "done" : "not done · optional"}</p>` : ""}
    </li>`;
  }).join("");
  return `  <header class="top"><a href="${isSteward ? "/console" : "/profile"}" style="color:inherit">jollimo.</a><span>&nbsp;·&nbsp;<a href="${isSteward ? "/console" : "/"}" >${isSteward ? "console" : "the shelf"}</a></span></header>
  <main class="discourse-shell">
    <p class="kicker">${isSteward ? "discourse · steward" : "discourse"}</p>
    <h1>${isSteward ? "Open a conversation." : "Join the conversation."}</h1>
    <p class="lede">${isSteward ? "A question worth staying with. Readers answer at length, in their own time; they mark it done when they are satisfied." : "A question from your steward. Write at length, save a working note, and mark it done when it feels finished. Nothing here is graded."}</p>
    ${isSteward ? `<form method="post" action="/discourse-create" class="discourse-create">
      <label class="door-field"><span>Class</span><select name="section">${sections.map((section) => `<option value="${esc(section.id)}"${section.id === chosen?.id ? " selected" : ""}>${esc(section.name)}</option>`).join("")}</select></label>
      <label class="door-field"><span>Opening question</span><textarea name="question" rows="3" maxlength="1200" required placeholder="What does Shelley make the reader responsible for?"></textarea></label>
      <button class="act" type="submit">Open the discourse</button>
    </form>` : ""}
    <section class="card">
      <h2 class="k">${isSteward ? "open discourses" : "open for you"}</h2>
      ${items ? `<ul class="discourse-list">${items}</ul>` : `<p class="small">${isSteward ? "No open discourses yet." : "Nothing open yet. Your steward will start one here."}</p>`}
    </section>
  </main>`;
}

export function discourseThreadPage({ prompt, response, isSteward, responses = [], people = new Map() }) {
  if (isSteward) {
    return `  <header class="top"><a href="/discourse" style="color:inherit">jollimo.</a><span>&nbsp;·&nbsp;<a href="/discourse">all discourses</a></span></header>
    <main class="discourse-shell">
      <p class="kicker">discourse · steward</p>
      <h1>${esc(prompt.body)}</h1>
      <p class="lede">${responses.length} ${responses.length === 1 ? "reply" : "replies"}. Only this steward and each reader can read a reply. Nothing is graded.</p>
      ${responses.map((row) => `<article class="discourse-reply">
        <p class="discourse-reply-head">${esc(people.get(row.account_id) || "a reader")} · ${row.tag === "discourse_done" ? "done" : "not done"} · ${words(row.body)} words</p>
        <div class="discourse-read">${esc(row.body).replace(/\n/g, "<br>")}</div>
      </article>`).join("") || '<p class="small">No replies yet.</p>'}
    </main>`;
  }
  return `  <header class="top"><a href="/discourse" style="color:inherit">jollimo.</a><span>&nbsp;·&nbsp;<a href="/discourse">all discourses</a></span></header>
  <main class="discourse-shell">
    <p class="kicker">discourse</p>
    <h1>${esc(prompt.body)}</h1>
    <p class="lede">A question, not a test. Write at length, save a working note, and mark it done when it feels finished.</p>
    <form method="post" action="/discourse-save" class="discourse-editor" data-discourse-form data-prompt="${esc(prompt.id)}" data-status="${response?.tag === "discourse_done" ? "done" : "working"}">
      <input type="hidden" name="prompt" value="${esc(prompt.id)}">
      <textarea name="body" rows="22" maxlength="30000" spellcheck="true" required placeholder="Start with a thought…">${esc(response?.body || "")}</textarea>
      <div class="discourse-tools">
        <span data-count>${words(response?.body || 0)} words</span>
        <span data-save-status>${response ? (response.tag === "discourse_done" ? "done · saved" : "not done · saved") : "not done"}</span>
      </div>
      <div class="discourse-actions">
        <button class="ghost" type="submit" name="status" value="working">Save</button>
        <button class="act" type="submit" name="status" value="done">Mark done</button>
      </div>
    </form>
  </main>
  <script src="/discourse.js" defer></script>`;
}
