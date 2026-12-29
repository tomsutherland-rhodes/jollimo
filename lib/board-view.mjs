import { pasteCueHtml } from "./paste-origin.mjs";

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

function pinControl(prompt, account) {
  if (account?.role !== "teacher") return "";
  return `<form method="post" action="/board-pin" class="board-lock-form"><input type="hidden" name="id" value="${esc(prompt.id)}"><input type="hidden" name="pinned" value="${prompt.pinned ? "false" : "true"}"><button type="submit" class="board-link">${prompt.pinned ? "Unpin" : "Pin to top"}</button></form>`;
}

function endorseControl(answer, account) {
  if (account?.role !== "teacher") return "";
  return `<form method="post" action="/board-endorse" class="board-lock-form"><input type="hidden" name="id" value="${esc(answer.id)}"><input type="hidden" name="endorsed" value="${answer.endorsed ? "false" : "true"}"><button type="submit" class="board-link">${answer.endorsed ? "Remove endorsement" : "Endorse"}</button></form>`;
}

function pollBlock(prompt) {
  const poll = prompt.poll;
  if (!poll) return "";
  const total = Number(poll.total || 0);
  const rows = (poll.options || []).map((option) => {
    const count = Number(poll.counts?.[option] || 0);
    const pct = total ? Math.round((count / total) * 100) : 0;
    const label = `<span class="board-poll-option">${esc(option)}</span><span class="board-poll-count">${count}${total ? ` · ${pct}%` : ""}</span><span class="board-poll-bar"><i style="width:${pct}%"></i></span>`;
    if (poll.myVote) return `<div class="board-poll-row${poll.myVote === option ? " chosen" : ""}">${label}</div>`;
    if (prompt.locked) return `<div class="board-poll-row">${label}</div>`;
    return `<form method="post" action="/board-poll-vote" class="board-poll-form"><input type="hidden" name="prompt" value="${esc(prompt.id)}"><input type="hidden" name="option" value="${esc(option)}"><button type="submit" class="board-poll-row">${label}</button></form>`;
  }).join("");
  return `<div class="board-poll">${rows}<p class="board-poll-total">${total ? `${n(total, "vote")}${poll.myVote ? ` · you voted “${esc(poll.myVote)}”` : ""}` : "No votes yet. Choose one."}</p></div>`;
}

function postCard(prompt, { section, account, link = true }) {
  return `<article class="board-post">
    ${voteRail(prompt)}
    <div class="board-post-main">
      <p class="board-post-meta">${esc(section?.name || "class board")} · steward · ${esc(when(prompt.created_at))}${prompt.pinned ? ` · <span class="board-badge pinned">pinned</span>` : ""}${prompt.leadReplied ? ` · <span class="board-badge lead">lead replied</span>` : ""}</p>
      <h2><a href="/discourse/open?id=${esc(prompt.id)}">${esc(prompt.body)}</a></h2>
      ${pollBlock(prompt)}
      <p class="board-post-foot">${n(prompt.answerCount || 0, "answer")} · ${n(prompt.commentCount || 0, "comment")} · ${prompt.locked ? "locked" : "open"} · ${link ? `<a href="/discourse/open?id=${esc(prompt.id)}">Open discussion →</a>` : ""}${actions(prompt, account)}${lockControl(prompt, account)}${pinControl(prompt, account)}</p>
    </div>
  </article>`;
}

export function boardPage({ section, prompts = [], account, notice = "", error = "", sort = "hot", reports = [], q = "", top = [] }) {
  const isTeacher = account?.role === "teacher";
  const keepQ = q ? `&q=${encodeURIComponent(q)}` : "";
  return `<main class="board-page">
    <header class="board-head">
      <p class="k">r/${esc(section?.name || "class")}</p>
      <h1>${esc(section?.name || "Class")}</h1>
      <p class="board-lede">A class-only board. Pen names only. Answers and comments are visible to everyone in this class — never indexed by search engines.</p>
      <nav class="board-sort" aria-label="Sort board">
        <a class="${sort === "hot" ? "on" : ""}" href="/discourse?section=${esc(section?.id || "")}&sort=hot${keepQ}">Hot</a>
        <a class="${sort === "new" ? "on" : ""}" href="/discourse?section=${esc(section?.id || "")}&sort=new${keepQ}">New</a>
        <a class="${sort === "top" ? "on" : ""}" href="/discourse?section=${esc(section?.id || "")}&sort=top${keepQ}">Top</a>
      </nav>
      <form method="get" action="/discourse" class="board-search" role="search">
        <input type="hidden" name="section" value="${esc(section?.id || "")}">
        ${sort !== "hot" ? `<input type="hidden" name="sort" value="${esc(sort)}">` : ""}
        <input type="search" name="q" value="${esc(q)}" placeholder="Search questions and answers" aria-label="Search the board">
        <button type="submit">Search</button>
        ${q ? `<a href="/discourse?section=${esc(section?.id || "")}${sort !== "hot" ? `&sort=${esc(sort)}` : ""}">Clear</a>` : ""}
      </form>
    </header>
    ${q ? `<p class="board-search-count">${n(prompts.length, "match")} for “${esc(q)}”</p>` : ""}
    ${!q && top.length ? `<section class="board-top" aria-label="Most discussed"><p class="k">most discussed</p><ol>${top.map((item) => `<li><a href="/discourse/open?id=${esc(item.id)}">${esc(item.body)}</a><span>${n(item.answers || 0, "answer")} · ${n(item.comments || 0, "comment")}</span></li>`).join("")}</ol></section>` : ""}
    ${notice ? `<p class="notice ok">${esc(notice)}</p>` : ""}
    ${error ? `<p class="notice warn">${esc(error)}</p>` : ""}
    ${isTeacher && reports.length ? `<section class="board-reports"><p class="k">reports · ${reports.length}</p><ul>${reports.slice(0, 8).map((report) => `<li><span>${esc(report.meta?.reason || "reader concern")}</span><small>${esc(when(report.at))}${report.meta?.prompt && report.meta?.tag !== "board_comment" ? ` · <a href="/discourse/open?id=${esc(report.meta.prompt)}">open thread</a>` : ""}</small></li>`).join("")}</ul></section>` : ""}
    ${isTeacher ? `<details class="board-compose" open><summary>Start a question</summary><form method="post" action="/discourse-create" class="board-compose-form"><input type="hidden" name="section" value="${esc(section?.id || "")}"><label>Question <textarea name="question" rows="3" maxlength="1200" required placeholder="What does Shelley make the reader responsible for?"></textarea></label><button class="act" type="submit">Post question</button></form></details>` : ""}
    ${isTeacher ? `<details class="board-compose"><summary>Start a poll</summary><form method="post" action="/discourse-create" class="board-compose-form"><input type="hidden" name="section" value="${esc(section?.id || "")}"><input type="hidden" name="kind" value="poll"><label>Question <textarea name="question" rows="3" maxlength="1200" required placeholder="Which text should the circle open next?"></textarea></label><label>Options — one per line (2–6) <textarea name="options" rows="4" required placeholder="Option one&#10;Option two&#10;Option three"></textarea></label><button class="act" type="submit">Post poll</button></form></details>` : ""}
    <section class="board-feed" aria-label="Board posts">
      ${prompts.length ? prompts.map((prompt) => postCard(prompt, { section, account })).join("") : q ? `<div class="board-empty"><p class="k">search</p><h2>No matches for “${esc(q)}”.</h2><p>Try a word from the question or an answer.</p></div>` : `<div class="board-empty"><p class="k">the board is quiet</p><h2>No questions yet.</h2><p>${isTeacher ? "Post the first question above." : "Your steward will post the first question."}</p></div>`}
    </section>
  </main>`;
}

export function boardThreadPage({ section, prompt, account, notice = "", error = "" }) {
  const isTeacher = account?.role === "teacher";
  return `<main class="board-page board-thread">
    <p class="small"><a href="/discourse?section=${esc(section?.id || "")}">← ${esc(section?.name || "board")}</a></p>
    ${notice ? `<p class="notice ok">${esc(notice)}</p>` : ""}
    ${error ? `<p class="notice warn">${esc(error)}</p>` : ""}
    ${postCard(prompt, { section, account, link: false })}
    ${prompt.locked ? `<p class="notice warn">This thread is locked. Answers and replies are closed; the discussion remains readable.</p>` : `<section class="board-answer-compose">
      <h2 class="k">${prompt.answers.some((answer) => answer.account_id === account?.id) ? "Edit your answer" : "Your answer"}</h2>
      <form method="post" action="/board-answer" class="board-answer-form" data-paste-origin>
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
          <p class="board-post-meta">${esc(answer.penName)} · ${esc(when(answer.created_at))}${answer.account_id === account?.id ? " · you" : ""}${answer.isLead ? " · club lead" : ""}</p>
          <p class="board-answer-body">${esc(answer.body)}</p>
          ${isTeacher ? pasteCueHtml(answer.pasteCue) : ""}
          ${answer.endorsed ? `<p class="board-endorsed">Endorsed by your club lead</p>` : ""}
          ${actions(answer, account)}${endorseControl(answer, account)}
          <div class="board-comments">
            ${answer.comments.map((comment) => `<div class="board-comment">${voteRail(comment)}<p><strong>${esc(comment.penName)}</strong> ${esc(comment.body)}</p>${isTeacher ? pasteCueHtml(comment.pasteCue) : ""}${actions(comment, account)}</div>`).join("")}
          </div>
          ${prompt.locked ? "" : `<form method="post" action="/board-comment" class="board-comment-form" data-paste-origin>
            <input type="hidden" name="answer" value="${esc(answer.id)}">
            <input name="body" maxlength="4000" required placeholder="Reply under your pen name.">
            <button type="submit">Reply</button>
          </form>`}
        </div>
      </article>`).join("") : `<div class="board-empty"><h2>No answers yet.</h2><p>Be the first to answer publicly.</p></div>`}
    </section>
  </main>`;
}
