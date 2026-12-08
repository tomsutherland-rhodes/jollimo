const esc = (value) => String(value ?? "").replace(/[<>&"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const when = (value) => {
  const date = new Date(value || 0);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};
const n = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function voteRail(item) {
  return `<form method="post" action="/board-vote" class="board-vote">
    <input type="hidden" name="id" value="${esc(item.id)}">
    <button type="submit" class="${item.myVote === 1 ? "voted" : ""}" ${item.myVote === 1 ? "disabled" : ""} aria-label="Upvote">▲</button>
    <span>${Number(item.score) || 0}</span>
  </form>`;
}

function actions(item, account) {
  const own = item.account_id && item.account_id === account?.id;
  const canRemove = account?.role === "teacher" || own;
  return `<span class="board-actions">${own ? "" : `<form method="post" action="/board-report"><input type="hidden" name="id" value="${esc(item.id)}"><input type="hidden" name="reason" value="reader concern"><button type="submit" class="board-link">Report</button></form>`}${canRemove ? `<form method="post" action="/board-remove"><input type="hidden" name="id" value="${esc(item.id)}"><button type="submit" class="board-link">Remove</button></form>` : ""}</span>`;
}

function lockControl(prompt, account) {
  if (account?.role !== "teacher") return "";
  return `<form method="post" action="/board-lock" class="board-lock-form"><input type="hidden" name="id" value="${esc(prompt.id)}"><input type="hidden" name="locked" value="${prompt.locked ? "false" : "true"}"><button type="submit" class="board-link">${prompt.locked ? "Unlock thread" : "Lock thread"}</button></form>`;
}

function postCard(prompt, { section, account, link = true }) {
  return `<article class="board-post">
    ${voteRail(prompt)}
    <div class="board-post-main">
      <p class="board-post-meta">${esc(section?.name || "class board")} · steward · ${esc(when(prompt.created_at))}</p>
      <h2><a href="/discourse/open?id=${esc(prompt.id)}">${esc(prompt.body)}</a></h2>
      <p class="board-post-foot">${n(prompt.answerCount || 0, "answer")} · ${n(prompt.commentCount || 0, "comment")} · ${prompt.locked ? "locked" : "open"} · ${link ? `<a href="/discourse/open?id=${esc(prompt.id)}">Open discussion →</a>` : ""}${actions(prompt, account)}${lockControl(prompt, account)}</p>
    </div>
  </article>`;
}

export function boardPage({ section, prompts = [], account, notice = "", error = "", sort = "hot", reports = [] }) {
  const isTeacher = account?.role === "teacher";
  return `<main class="board-page">
    <header class="board-head">
      <p class="k">r/${esc(section?.name || "class")}</p>
      <h1>${esc(section?.name || "Class")}</h1>
      <p class="board-lede">A class-only board. Pen names only. Answers and comments are visible to everyone in this class — never indexed by search engines.</p>
      <nav class="board-sort" aria-label="Sort board">
        <a class="${sort === "hot" ? "on" : ""}" href="/discourse?section=${esc(section?.id || "")}&sort=hot">Hot</a>
        <a class="${sort === "new" ? "on" : ""}" href="/discourse?section=${esc(section?.id || "")}&sort=new">New</a>
        <a class="${sort === "top" ? "on" : ""}" href="/discourse?section=${esc(section?.id || "")}&sort=top">Top</a>
      </nav>
    </header>
    ${notice ? `<p class="notice ok">${esc(notice)}</p>` : ""}
    ${error ? `<p class="notice warn">${esc(error)}</p>` : ""}
    ${isTeacher && reports.length ? `<section class="board-reports"><p class="k">reports · ${reports.length}</p><ul>${reports.slice(0, 8).map((report) => `<li><span>${esc(report.meta?.reason || "reader concern")}</span><small>${esc(when(report.at))}${report.meta?.prompt && report.meta?.tag !== "board_comment" ? ` · <a href="/discourse/open?id=${esc(report.meta.prompt)}">open thread</a>` : ""}</small></li>`).join("")}</ul></section>` : ""}
    ${isTeacher ? `<details class="board-compose" open><summary>Start a question</summary><form method="post" action="/discourse-create" class="board-compose-form"><input type="hidden" name="section" value="${esc(section?.id || "")}"><label>Question <textarea name="question" rows="3" maxlength="1200" required placeholder="What does Shelley make the reader responsible for?"></textarea></label><button class="act" type="submit">Post question</button></form></details>` : ""}
    <section class="board-feed" aria-label="Board posts">
      ${prompts.length ? prompts.map((prompt) => postCard(prompt, { section, account })).join("") : `<div class="board-empty"><p class="k">the board is quiet</p><h2>No questions yet.</h2><p>${isTeacher ? "Post the first question above." : "Your steward will post the first question."}</p></div>`}
    </section>
  </main>`;
}

export function boardThreadPage({ section, prompt, account, notice = "", error = "" }) {
  return `<main class="board-page board-thread">
    <p class="small"><a href="/discourse?section=${esc(section?.id || "")}">← ${esc(section?.name || "board")}</a></p>
    ${notice ? `<p class="notice ok">${esc(notice)}</p>` : ""}
    ${error ? `<p class="notice warn">${esc(error)}</p>` : ""}
    ${postCard(prompt, { section, account, link: false })}
    ${prompt.locked ? `<p class="notice warn">This thread is locked. Answers and replies are closed; the discussion remains readable.</p>` : `<section class="board-answer-compose">
      <h2 class="k">${prompt.answers.some((answer) => answer.account_id === account?.id) ? "Edit your answer" : "Your answer"}</h2>
      <form method="post" action="/board-answer" class="board-answer-form">
        <input type="hidden" name="prompt" value="${esc(prompt.id)}">
        <textarea name="body" rows="4" maxlength="4000" required placeholder="Answer publicly under your pen name.">${esc(prompt.answers.find((answer) => answer.account_id === account?.id)?.body || "")}</textarea>
        <button class="act" type="submit">Post answer</button>
      </form>
      <p class="small">Public to this class. Pen names only. No search indexing.</p>
    </section>`}
    <section class="board-answers" aria-label="Answers">
      ${prompt.answers.length ? prompt.answers.map((answer) => `<article class="board-answer">
        ${voteRail(answer)}
        <div class="board-answer-main">
          <p class="board-post-meta">${esc(answer.penName)} · ${esc(when(answer.created_at))}${answer.account_id === account?.id ? " · you" : ""}</p>
          <p class="board-answer-body">${esc(answer.body)}</p>
          ${actions(answer, account)}
          <div class="board-comments">
            ${answer.comments.map((comment) => `<div class="board-comment">${voteRail(comment)}<p><strong>${esc(comment.penName)}</strong> ${esc(comment.body)}</p>${actions(comment, account)}</div>`).join("")}
          </div>
          ${prompt.locked ? "" : `<form method="post" action="/board-comment" class="board-comment-form">
            <input type="hidden" name="answer" value="${esc(answer.id)}">
            <input name="body" maxlength="4000" required placeholder="Reply under your pen name.">
            <button type="submit">Reply</button>
          </form>`}
        </div>
      </article>`).join("") : `<div class="board-empty"><h2>No answers yet.</h2><p>Be the first to answer publicly.</p></div>`}
    </section>
  </main>`;
}
