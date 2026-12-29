// PRIVATE MESSAGES — two people, one thread. The operator can read; messages are screened for safety.
import { pasteCue, pasteCueHtml } from "./paste-origin.mjs";

const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));
const when = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
const categoryLabel = (category) => (String(category) === "sexual" ? "adult" : category);
const badge = (text, kind = "") => `<span class="msg-badge ${kind}">${esc(text)}</span>`;

const personHref = (person, role) =>
  role === "teacher"
    ? `/messages?reader=${encodeURIComponent(person.accountId)}&section=${encodeURIComponent(person.sectionId)}`
    : `/messages?with=${encodeURIComponent(person.accountId)}&section=${encodeURIComponent(person.sectionId)}`;

export function messagesPage({ account, people, selected, messages, error = "", notice = "" }) {
  const person = selected?.person;
  const isTeacher = account.role === "teacher";
  const otherName = person ? person.name : "nobody";
  const firstUnread = messages.find((message) => !message.read_at && message.sender_id !== account.id)?.id;

  const list = people.length
    ? people.map((item) => {
        const active = person && item.accountId === person.accountId && item.sectionId === person.sectionId;
        const latest = selected?.latestByPerson?.get(`${item.sectionId}|${item.accountId}`) || null;
        const unread = selected?.unreadByPerson?.get(`${item.sectionId}|${item.accountId}`) || 0;
        return `<a class="msg-person ${active ? "on" : ""}" href="${personHref(item, account.role)}">
          <span class="msg-avatar" aria-hidden="true">${esc(String(item.name || "?").slice(0, 1).toUpperCase())}</span>
          <span class="msg-person-text"><span class="msg-person-name">${esc(item.name)}</span>
          <span class="msg-person-sub">${esc(item.sectionName || "")}${unread ? ` · <b>${unread} new</b>` : ""}</span>
          ${latest ? `<span class="msg-person-last">${esc(String(latest.body).slice(0, 70))}</span>` : `<span class="msg-person-last">No messages yet</span>`}</span>
        </a>`;
      }).join("")
    : `<p class="msg-empty">${isTeacher ? "No readers in your group yet." : "You are not in a group yet."}</p>`;

  const thread = messages.length
    ? messages.map((message) => {
        const mine = message.sender_id === account.id;
        const audit = message.audit || {};
        return `<article class="msg-bubble ${mine ? "mine" : "theirs"} ${message.urgent ? "urgent" : ""} ${message.held ? "held" : ""}" ${message.id === firstUnread ? `data-first-unread` : ""}>
          ${!mine && isTeacher ? "" : ""}
          ${message.note_id ? `<blockquote class="msg-quote">“${esc(message.quote || "an annotation")}”</blockquote><p class="msg-annotation">${badge("on an annotation", "quiet")}</p>` : ""}
          <p class="msg-body">${esc(message.body)}</p>
          ${isTeacher ? pasteCueHtml(pasteCue(message.paste_meta)) : ""}
          <p class="msg-meta">${mine ? "you" : esc(otherName)} · ${esc(when(message.created_at))}${message.urgent ? ` · ${badge("urgent", "bad")}` : ""}${message.held ? ` · ${badge("stopped for review", "bad")}` : ""}${mine ? ` <span class="msg-tick ${message.read_at ? "read" : "sent"}" title="${message.read_at ? "Read " + esc(when(message.read_at)) : "Sent, not read yet"}" aria-label="${message.read_at ? "Read" : "Sent"}">${message.read_at ? "✓✓" : "✓"}</span>` : ""}</p>
          ${isTeacher && (message.categories?.length || audit.rationale) ? `<p class="msg-audit">${badge(message.audit_source || "screened", "quiet")} ${(message.categories || []).map((category) => badge(categoryLabel(category), message.urgent ? "bad" : "warn")).join(" ")} ${audit.rationale ? `<span>${esc(audit.rationale)}</span>` : ""}</p>` : ""}
        </article>`;
      }).join("")
    : `<p class="msg-empty">No messages yet. ${isTeacher ? "Say something you noticed." : "You can write first."}</p>`;

  return `<div class="msg-shell">
    <header class="head"><p class="k">messages · private</p><h1>${isTeacher ? "A word with a reader." : "A word with your club lead."}</h1>
    <p class="lede">Private between the two of you. Every message is screened for safety, and the operator can read the thread. Nothing here is a grade.</p></header>
    ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
    ${notice ? `<p class="club-notice">${esc(notice)}</p>` : ""}
    <div class="msg-layout">
      <nav class="msg-people">${list}</nav>
      <section class="msg-panel">
        ${person ? `<header class="msg-panel-head"><h2>${esc(otherName)}</h2><span>${esc(person.sectionName || "")}</span></header>` : ""}
        <div class="msg-thread">${person ? thread : `<p class="msg-empty">Choose someone to write to.</p>`}</div>
        ${person ? `<form method="post" action="/message" class="msg-form" data-paste-origin>
          <input type="hidden" name="reader" value="${esc(selected.readerId)}">
          <input type="hidden" name="steward" value="${esc(selected.stewardId)}">
          <input type="hidden" name="section" value="${esc(selected.sectionId)}">
          <label class="door-field"><span>Write</span><textarea name="body" rows="3" maxlength="2000" required placeholder="Say what you noticed, or ask a question."></textarea></label>
          <div class="msg-form-row"><button class="act club-submit" type="submit">Send privately</button><span class="small">This is screened before it lands.</span></div>
        </form>` : ""}
      </section>
    </div>
    <p class="small"><a class="pill" href="${isTeacher ? "/console" : "/profile"}">← ${isTeacher ? "console" : "your reading"}</a></p>
  </main>`;
}

const threadKey = (thread) => `${thread.sectionId}|${thread.readerId}|${thread.stewardId}`;

export function operatorMessagesPage({ threads = [], selected = null, q = "", filter = "", total = 0, error = "", notice = "" }) {
  const list = threads.length
    ? threads.map((thread) => {
        const last = thread.messages[thread.messages.length - 1];
        const active = selected && threadKey(selected) === threadKey(thread);
        return `<a class="op-thread ${active ? "on" : ""}" href="/operator-messages?thread=${encodeURIComponent(threadKey(thread))}${q ? `&q=${encodeURIComponent(q)}` : ""}${filter ? `&filter=${encodeURIComponent(filter)}` : ""}">
          <span class="op-thread-avatar" aria-hidden="true">${esc(String(thread.readerName || "?").slice(0, 1).toUpperCase())}</span>
          <span class="op-thread-text">
            <span class="op-thread-name">${esc(thread.readerName)}</span>
            <span class="op-thread-sub">${esc(thread.stewardName)}${thread.urgent ? " · flagged" : ""}</span>
            <span class="op-thread-last">${esc(String(last?.body || "No messages").slice(0, 80))}</span>
          </span>
          <span class="op-thread-side"><span>${esc(last ? when(last.created_at) : "")}</span>${thread.urgent ? badge("urgent", "bad") : ""}</span>
        </a>`;
      }).join("")
    : `<p class="op-empty">No threads match.</p>`;

  const conversation = !selected
    ? `<section class="op-conversation"><p class="op-empty">Choose a thread to read it.</p></section>`
    : `<section class="op-conversation">
        <header class="op-conversation-head">
          <div><p class="k">private thread</p><h2>${esc(selected.readerName)} ↔ ${esc(selected.stewardName)}</h2></div>
          <div class="op-conversation-meta"><span>${selected.messages.length} message${selected.messages.length === 1 ? "" : "s"}</span><a class="op-btn" href="/reader-record?id=${encodeURIComponent(selected.readerId)}">Open reader</a></div>
        </header>
        <div class="op-conversation-body">
          ${selected.messages.map((message) => `<article class="op-message ${message.urgent ? "urgent" : ""}">
            ${message.note_id ? `<blockquote class="op-message-quote">“${esc(message.quote || "an annotation")}”</blockquote>` : ""}
            <p class="op-message-body">${esc(message.body)}</p>
            ${pasteCueHtml(pasteCue(message.paste_meta))}
            <p class="op-message-meta">${esc(message.sender_id === selected.readerId ? selected.readerName : selected.stewardName)} · ${esc(when(message.created_at))}${message.held ? ` · ${badge("held", "bad")}` : ""}${message.urgent ? ` · ${badge("urgent", "bad")}` : ""}</p>
            ${(message.categories || []).length || message.audit?.rationale ? `<p class="op-message-audit">${badge(message.audit_source || "screened", "quiet")} ${(message.categories || []).map((category) => badge(categoryLabel(category), message.urgent ? "bad" : "warn")).join(" ")} ${esc(message.audit?.rationale || "")}</p>` : ""}
          </article>`).join("")}
        </div>
      </section>`;

  return `<div class="op-shell op-messages-shell">
    <header class="op-hero">
      <div class="op-hero-copy"><p class="k">operator · messages</p><h1>Private threads.</h1>
        <p class="op-lede">Read-only. Every message was screened for safety before delivery; urgent and held messages are marked.</p></div>
      <div class="op-hero-side"><nav class="op-nav"><a href="/operator">← Operator</a><a class="on" href="/operator-messages">Messages</a></nav></div>
    </header>
    ${error ? `<p class="op-alert bad">${esc(error)}</p>` : ""}
    ${notice ? `<p class="op-alert ok">${esc(notice)}</p>` : ""}
    <form method="get" action="/operator-messages" class="op-message-filter">
      <input name="q" value="${esc(q)}" placeholder="search reader, steward or text">
      <select name="filter"><option value=""${filter === "" ? " selected" : ""}>all threads</option><option value="flagged"${filter === "flagged" ? " selected" : ""}>flagged only</option></select>
      <button class="op-btn" type="submit">Search</button>
      <span class="op-hint">${threads.length} of ${total} threads</span>
    </form>
    <div class="op-messages-layout">
      <nav class="op-thread-list">${list}</nav>
      ${conversation}
    </div>
  </div>`;
}
