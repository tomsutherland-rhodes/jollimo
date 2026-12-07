const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const when = (value) => {
  const date = new Date(value || 0);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

export function glossDebatePage({ debate, notice = "", error = "", user = null }) {
  if (!debate) {
    return `<div class="gloss-debate-page"><p class="small">That definition is not available to this class.</p><p><a href="/">Back to the shelf</a></p></div>`;
  }
  const definition = debate.definition;
  return `<div class="gloss-debate-page">
    <header class="head">
      <p class="k">debating a definition</p>
      <h1>“${esc(definition.word)}”</h1>
      <p class="lede">${esc(definition.body)}</p>
      <p class="small">${esc(definition.penName)} · ${esc(definition.language === "zh" ? "中文" : "English")} · ${esc(when(definition.created_at))}</p>
    </header>
    ${notice ? `<p class="notice ok">${esc(notice)}</p>` : ""}
    ${error ? `<p class="notice warn">${esc(error)}</p>` : ""}
    <section class="claim-compose">
      <h2 class="k">add to the debate</h2>
      <form method="post" action="/gloss-debate" class="claim-form">
        <input type="hidden" name="id" value="${esc(definition.id)}">
        <label>Your argument <textarea name="body" rows="3" maxlength="600" required placeholder="What does this definition get wrong, or what does it miss?"></textarea></label>
        <button class="act" type="submit">Add argument</button>
      </form>
      <p class="small">${user ? "Signed in." : "Sign in to post."}</p>
    </section>
    <section class="gloss-debate-list" aria-label="Definition debate">
      ${debate.comments.length ? debate.comments.map((comment) => `<article class="claim-card">
        <p class="claim-body">${esc(comment.body)}</p>
        <p class="claim-meta">${esc(comment.penName)} · ${esc(when(comment.created_at))}</p>
      </article>`).join("") : `<p class="small">No arguments yet. The definition stands unchallenged.</p>`}
    </section>
    <p class="small"><a href="/book/${esc(definition.book)}/${esc(definition.chapter)}/">Back to the reading</a></p>
  </div>`;
}
