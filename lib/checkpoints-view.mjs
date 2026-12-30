const esc = (value) => String(value ?? "").replace(/[<>&"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const when = (value) => {
  const date = new Date(value || 0);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
const categoryLabel = {
  specific_explained: "specific and explained",
  specific_unexplained: "specific but unexplained",
  vague: "vague",
  attempted_clarification: "attempted clarification",
  insufficient: "insufficient evidence",
};

function taskCard(checkpoint, section) {
  return `<article class="checkpoint-review-card" id="checkpoint-${esc(checkpoint.id)}">
    <div class="checkpoint-review-meta"><span>${esc(checkpoint.penName)}</span><span>${esc(checkpoint.unit)}</span><span>${esc(when(checkpoint.created_at))}</span></div>
    <p class="checkpoint-review-question">${esc(checkpoint.quote || "Checkpoint")}</p>
    <p class="checkpoint-review-answer">${esc(checkpoint.body)}</p>
    ${checkpoint.draft ? `<div class="checkpoint-ai-draft">
      <div class="checkpoint-ai-head"><p class="k">AI draft · not yet judged</p><span>${checkpoint.draft.confidence != null ? `${Math.round(Number(checkpoint.draft.confidence) * 100)}% confidence` : "confidence unavailable"}</span></div>
      ${checkpoint.draft.evidence ? `<blockquote>“${esc(checkpoint.draft.evidence)}”</blockquote>` : `<p class="small">No exact evidence found in the reader's answer.</p>`}
      <p><strong>${esc(categoryLabel[checkpoint.draft.category] || checkpoint.draft.category || "insufficient evidence")}</strong> · ${esc(checkpoint.draft.draft || "")}</p>
      ${checkpoint.draft.nextStep ? `<p class="small">Next step: ${esc(checkpoint.draft.nextStep)}</p>` : ""}
    </div>` : `<form method="post" action="/checkpoint-draft" class="checkpoint-draft-form">
      <input type="hidden" name="id" value="${esc(checkpoint.id)}">
      <input type="hidden" name="section" value="${esc(section?.id || "")}">
      <button class="ghost" type="submit">Generate AI draft</button>
      <p class="small">Nothing is sent to the AI provider until you click this. The reader's checkpoint answer will be sent to generate a draft.</p>
    </form>`}
    <form method="post" action="/checkpoint-judgment" class="checkpoint-judgment-form">
      <input type="hidden" name="id" value="${esc(checkpoint.id)}">
      <input type="hidden" name="section" value="${esc(section?.id || "")}">
      <label>Teacher judgment <textarea name="body" rows="3" maxlength="1200" required>${esc(checkpoint.draft?.draft || "")}</textarea></label>
      <div class="checkpoint-judgment-actions">
        <button class="act" type="submit" name="decision" value="approved">Approve draft</button>
        <button class="act" type="submit" name="decision" value="edited">Save &amp; approve</button>
        <button class="ghost" type="submit" name="decision" value="rejected">Reject</button>
        <button class="ghost" type="submit" name="decision" value="insufficient">Insufficient</button>
      </div>
      <p class="small">The final judgment is written under your teacher account. The AI draft remains a draft.</p>
    </form>
  </article>`;
}

function doneCard(checkpoint, justDone) {
  return `<article class="checkpoint-review-card is-done${checkpoint.id === justDone ? " just-done" : ""}" id="checkpoint-${esc(checkpoint.id)}">
    <div class="checkpoint-review-meta"><span>${esc(checkpoint.penName)}</span><span>${esc(checkpoint.unit)}</span><span>${esc(when(checkpoint.judgment?.created_at || checkpoint.created_at))}</span><span class="checkpoint-done-stamp">${checkpoint.id === justDone ? "just judged" : "done"}</span></div>
    <p class="checkpoint-review-question">${esc(checkpoint.quote || "Checkpoint")}</p>
    <p class="checkpoint-review-answer">${esc(checkpoint.body)}</p>
    <div class="checkpoint-final-judgment"><p class="k">Teacher judgment · ${esc(checkpoint.judgment?.quote || "recorded")}</p><p>${esc(checkpoint.judgment?.body || "")}</p></div>
  </article>`;
}

export function checkpointsView({ section, checkpoints = [], pending = null, completed = null, justDone = "", notice = "", error = "" }) {
  const waiting = pending ?? checkpoints.filter((row) => !row.judgment);
  const done = completed ?? checkpoints.filter((row) => row.judgment);
  return `<main class="checkpoint-review-page">
    <header class="checkpoint-review-head">
      <p class="k">checkpoints · teacher review · ${waiting.length} waiting</p>
      <h1>${esc(section?.name || "Class")}</h1>
      <p class="lede">A draft is not a judgment. Read the reader, then approve, edit, reject or mark it insufficient. Nothing is graded.</p>
      <p class="small"><a href="/console?section=${esc(section?.id || "")}">← console</a>${done.length ? ` · <a href="#done">${done.length} judged</a>` : ""}</p>
    </header>
    ${notice ? `<p class="notice ok">${esc(notice)}</p>` : ""}
    ${error ? `<p class="notice warn">${esc(error)}</p>` : ""}
    ${waiting.length ? `<section class="checkpoint-task-list" aria-label="Checkpoints waiting for judgment">${waiting.map((checkpoint) => taskCard(checkpoint, section)).join("")}</section>` : `<section class="checkpoint-empty"><h2>Queue clear.</h2><p>No checkpoints are waiting for judgment.</p></section>`}
    ${done.length ? `<details class="checkpoint-done" id="done"${justDone ? " open" : ""}>
      <summary>${done.length} judged · struck off the queue</summary>
      <div class="checkpoint-task-list">${done.map((checkpoint) => doneCard(checkpoint, justDone)).join("")}</div>
    </details>` : ""}
  </main>`;
}
