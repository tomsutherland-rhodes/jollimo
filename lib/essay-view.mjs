// ESSAY SURFACES — the steward asks, the reader writes, the steward reads.

const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const words = (text) => String(text || "").split(/\s+/).filter(Boolean).length;
const when = (iso) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export function essaysPage({ role, prompts = [], chosen = null, sections = [], statuses = new Map(), counts = new Map() }) {
  const isSteward = role === "teacher" || role === "operator";
  const items = prompts.map((prompt) => {
    const due = prompt.quote ? ` · due ${esc(prompt.quote)}` : "";
    const status = statuses.get(prompt.id);
    const count = counts.get(prompt.id) || 0;
    return `<li class="essay-prompt-row">
      <p class="small">${esc(when(prompt.created_at))}${due}${isSteward ? ` · ${count} response${count === 1 ? "" : "s"}` : ""}</p>
      <p><a href="/essay?id=${esc(prompt.id)}">${esc(prompt.body)}</a></p>
      ${!isSteward ? `<p class="small">${status === "submitted" ? "submitted" : status === "draft" ? "draft saved" : "not started"}</p>` : ""}
    </li>`;
  }).join("");
  return `  <header class="top"><a href="${isSteward ? "/console" : "/profile"}" style="color:inherit">jollimo.</a><span><a href="${isSteward ? "/console" : "/"}" >${isSteward ? "console" : "the shelf"}</a></span></header>
  <main class="essay-shell">
    <p class="kicker">${isSteward ? "essay questions · steward" : "essay questions"}</p>
    <h1>${isSteward ? "Ask for writing." : "Write back."}</h1>
    <p class="lede">${isSteward ? "A question for the whole class, answered at length. Only you and the writer can read a response." : "Long-form answers to your steward’s questions. Only you and your steward can read what you write."}</p>
    ${isSteward ? `<form method="post" action="/essay-create" class="essay-create">
      <input type="hidden" name="section" value="${esc(chosen?.id || "")}">
      <label class="door-field"><span>Class</span><select name="section">${sections.map((section) => `<option value="${esc(section.id)}"${section.id === chosen?.id ? " selected" : ""}>${esc(section.name)}</option>`).join("")}</select></label>
      <label class="door-field"><span>Essay question</span><textarea name="question" rows="3" maxlength="1200" required placeholder="What does Shelley make the reader feel responsible for?"></textarea></label>
      <label class="door-field"><span>Due (optional)</span><input type="date" name="due"></label>
      <button class="act" type="submit">Set the question</button>
    </form>` : ""}
    <section class="card">
      <h2 class="k">${isSteward ? "questions set" : "set for you"}</h2>
      ${items ? `<ul class="essay-list">${items}</ul>` : `<p class="small">${isSteward ? "No essay questions yet." : "Nothing set yet. Your steward will add a question here."}</p>`}
    </section>
  </main>`;
}

export function essayPage({ prompt, response, isSteward, responses = [], people = new Map() }) {
  if (isSteward) {
    return `  <header class="top"><a href="/essays" style="color:inherit">jollimo.</a><span><a href="/essays">all questions</a></span></header>
    <main class="essay-shell">
      <p class="kicker">essay question · steward</p>
      <h1>${esc(prompt.body)}</h1>
      <p class="lede">${prompt.quote ? `Due ${esc(prompt.quote)} · ` : ""}${responses.length} response${responses.length === 1 ? "" : "s"}. Only this steward and each reader can read a response.</p>
      ${responses.map((row) => `<article class="essay-response">
        <p class="essay-response-head">${esc(people.get(row.account_id) || "a reader")} · ${row.tag === "essay_submitted" ? "submitted" : "draft"} · ${words(row.body)} words</p>
        <div class="essay-read">${esc(row.body).replace(/\n/g, "<br>")}</div>
      </article>`).join("") || '<p class="small">No responses yet.</p>'}
    </main>`;
  }
  return `  <header class="top"><a href="/essays" style="color:inherit">jollimo.</a><span><a href="/essays">all questions</a></span></header>
  <main class="essay-shell">
    <p class="kicker">essay question</p>
    <h1>${esc(prompt.body)}</h1>
    <p class="lede">${prompt.quote ? `Due ${esc(prompt.quote)}. ` : ""}Write at length. Save a draft; submit when it is finished.</p>
    <form method="post" action="/essay-save" class="essay-editor" data-essay-form data-prompt="${esc(prompt.id)}">
      <input type="hidden" name="prompt" value="${esc(prompt.id)}">
      <textarea name="body" rows="22" maxlength="30000" spellcheck="true" required placeholder="Begin writing…">${esc(response?.body || "")}</textarea>
      <div class="essay-tools">
        <span data-count>${words(response?.body || 0)} words</span>
        <span data-save-status>${response ? "saved" : "not saved"}</span>
      </div>
      <div class="essay-actions">
        <button class="ghost" type="submit" name="status" value="draft">Save draft</button>
        <button class="act" type="submit" name="status" value="submitted">Submit essay</button>
      </div>
    </form>
  </main>
  <script src="/essay.js" defer></script>`;
}
