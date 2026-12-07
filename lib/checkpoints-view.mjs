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

export function checkpointsView({ section, checkpoints = [], notice = "", error = "" }) {
  return `<main class="checkpoint-review-page">
    <header class="checkpoint-review-head">
      <p class="k">checkpoints · teacher review</p>
      <h1>${esc(section?.name || "Class")}</h1>
      <p class="lede">A draft is not a judgment. Read the reader, then approve, edit, reject or mark it insufficient. Nothing is graded.</p>
      <p class="small"><a href="/console?section=${esc(section?.id || "")}">← console</a></p>
    </header>
    ${notice ? `<p class="notice ok">${esc(notice)}</p>` : ""}
    ${error ? `<p class="notice warn">${esc(error)}</p>` : ""}
    ${checkpoints.length ? checkpoints.map((checkpoint) => `<article class="checkpoint-review-card">
      <div class="checkpoint-review-meta"><span>${esc(checkpoint.penName)}</span><span>${esc(checkpoint.unit)}</span><span>${esc(when(checkpoint.created_at))}</span></div>
      <p class="checkpoint-review-question">${esc(checkpoint.quote || "Checkpoint")}</p>
      <p class="checkpoint-review-answer">${esc(checkpoint.body)}</p>
      ${checkpoint.draft ? `<div class="checkpoint-ai-draft">
        <div class="checkpoint-ai-head"><p class="k">${checkpoint.judgment ? "AI draft · superseded by teacher" : "AI draft · not yet judged"}</p><span>${checkpoint.draft.confidence != null ? `${Math.round(Number(checkpoint.draft.confidence) * 100)}% confidence` : "confidence unavailable"}</span></div>
        ${checkpoint.draft.evidence ? `<blockquote>“${esc(checkpoint.draft.evidence)}”</blockquote>` : `<p class="small">No exact evidence found in the reader's answer.</p>`}
        <p><strong>${esc(categoryLabel[checkpoint.draft.category] || checkpoint.draft.category || "insufficient evidence")}</strong> · ${esc(checkpoint.draft.draft || "")}</p>
        ${checkpoint.draft.nextStep ? `<p class="small">Next step: ${esc(checkpoint.draft.nextStep)}</p>` : ""}
      </div>` : `<p class="small checkpoint-no-draft">No AI draft is available. Write the judgment yourself.</p>`}
      ${checkpoint.judgment ? `<div class="checkpoint-final-judgment"><p class="k">Teacher judgment · ${esc(checkpoint.judgment.quote)}</p><p>${esc(checkpoint.judgment.body)}</p></div>` : ""}
      <form method="post" action="/checkpoint-judgment" class="checkpoint-judgment-form">
        <input type="hidden" name="id" value="${esc(checkpoint.id)}">
        <input type="hidden" name="section" value="${esc(section?.id || "")}">
        <label>Teacher judgment <textarea name="body" rows="3" maxlength="1200" required>${esc(checkpoint.judgment?.body || checkpoint.draft?.draft || "")}</textarea></label>
        <div class="checkpoint-judgment-actions">
          <button class="act" type="submit" name="decision" value="approved">Approve draft</button>
          <button class="act" type="submit" name="decision" value="edited">Save &amp; approve</button>
          <button class="ghost" type="submit" name="decision" value="rejected">Reject</button>
          <button class="ghost" type="submit" name="decision" value="insufficient">Insufficient</button>
        </div>
        <p class="small">The final judgment is written under your teacher account. The AI draft remains a draft.</p>
      </form>
    </article>`).join("") : `<section class="checkpoint-empty"><h2>No checkpoints yet.</h2><p>When readers save a checkpoint, it appears here for review.</p></section>`}
  </main>`;
}
