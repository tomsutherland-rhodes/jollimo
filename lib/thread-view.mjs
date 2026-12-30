// A THREAD ROOM — the annotation, its nested replies, and its heat.
// The room is a forum, not a chat window; the reading page keeps only a link.

import { pasteCueHtml } from "./paste-origin.mjs";

const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const when = (iso) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

const heatMark = (level = 0) => `<span class="heat-dots" aria-label="Heat ${level} of 5">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= level ? "on" : ""}"></i>`).join("")}</span>`;
const person = (entry) => (entry.accountId && entry.role !== "teacher"
  ? `<a class="thread-person" href="/reader?id=${encodeURIComponent(entry.accountId)}">${esc(entry.penName)}</a>`
  : esc(entry.penName));

function node(entry) {
  const depth = Math.min(3, entry.depth || 0);
  const canReply = depth < 2;
  return `<article class="thread-post depth-${depth}" id="reply-${esc(entry.id)}">
    <p class="thread-post-meta">${person(entry)} · ${esc(when(entry.created))}${depth === 0 ? ' · <span class="thread-root-mark">root</span>' : ""}</p>
    <p class="thread-post-body">${esc(entry.body)}</p>
    ${pasteCueHtml(entry.pasteCue)}
    <div class="thread-post-actions">
      ${canReply ? `<a href="?id=${esc(entry.rootId)}&amp;reply=${esc(entry.id)}#reply-form">Reply</a>` : `<span class="small">deepest reply</span>`}
      <a href="#reply-${esc(entry.id)}">Permalink</a>
    </div>
    ${(entry.children || []).map(node).join("")}
  </article>`;
}

export function threadView({ root, votes, heat, unit, selected, canReply, error = "", back: requestedBack = "" }) {
  const helpful = votes.filter((vote) => Number(vote.value) === 1).length;
  const against = votes.filter((vote) => Number(vote.value) === -1).length;
  const book = String(unit || "").split("::")[0];
  const fallback = book ? `/${encodeURIComponent(book)}/` : "/";
  const safeBack = (() => {
    const raw = String(requestedBack || "");
    if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) return fallback;
    try {
      const parsed = new URL(raw, "https://jollimo.invalid");
      if (parsed.origin !== "https://jollimo.invalid") return fallback;
      if (parsed.pathname === "/thread" || parsed.pathname.startsWith("/thread/") || parsed.pathname === "/login" || parsed.pathname === "/logout") return fallback;
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return fallback;
    }
  })();
  const backLabel = safeBack !== fallback ? "back to the text" : "back to the book";
  return `  <header class="top" style="grid-column:1/-1; justify-content:flex-end"><span><a href="${esc(safeBack)}">${backLabel}</a> &nbsp;·&nbsp; <a href="/">the shelf</a></span></header>
  <main class="thread-room">
    <p class="kicker">thread room · ${esc(unit)}</p>
    <h1>On “${esc(root.quote || root.body.slice(0, 70))}”</h1>
    ${error ? `<p class="thread-error">${esc(error)}</p>` : ""}
    <p class="thread-room-lede">${heatMark(heat.level)} Heat ${heat.level}/5 · ${helpful} helpful · ${against} against · ${root.descendants || 0} repl${root.descendants === 1 ? "y" : "ies"}</p>
    <article class="thread-post thread-root" id="thread-root">
      <p class="thread-post-meta">${person(root)} · ${esc(when(root.created))} · root</p>
      <p class="thread-post-body">${esc(root.body)}</p>
      ${pasteCueHtml(root.pasteCue)}
      <div class="thread-post-actions"><a href="${esc(safeBack)}">Back to the text</a> <a href="#thread-root">Permalink</a></div>
    </article>
    <section class="thread-tree" aria-label="Replies">
      ${(root.children || []).map(node).join("") || '<p class="small">No replies yet. Start the room.</p>'}
    </section>
    ${canReply ? `<form method="post" action="/reply" class="thread-reply-form" id="reply-form" data-paste-origin>
      <p class="k">${selected && selected.id !== root.id ? "reply to " + esc(selected.penName) : "reply to the thread"}</p>
      <input type="hidden" name="parent" value="${esc(selected ? selected.id : root.id)}">
      <input type="hidden" name="redirect" value="/thread?id=${esc(root.id)}${safeBack !== fallback ? `&back=${encodeURIComponent(safeBack)}` : ""}">
      <textarea name="body" rows="4" maxlength="400" required placeholder="Add to this reading…"></textarea>
      <button class="act" type="submit">Post reply</button>
    </form>` : '<p class="small">This thread has reached its three-level depth.</p>'}
  </main>`;
}
