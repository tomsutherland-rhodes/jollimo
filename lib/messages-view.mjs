// PRIVATE MESSAGES — two people, one thread. The operator can read; Qwen screens every message.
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
          <p class="msg-meta">${mine ? "you" : esc(otherName)} · ${esc(when(message.created_at))}${message.urgent ? ` · ${badge("urgent", "bad")}` : ""}${message.held ? ` · ${badge("stopped for review", "bad")}` : ""}${mine ? ` <span class="msg-tick ${message.read_at ? "read" : "sent"}" title="${message.read_at ? "Read " + esc(when(message.read_at)) : "Sent, not read yet"}" aria-label="${message.read_at ? "Read" : "Sent"}">${message.read_at ? "✓✓" : "✓"}</span>` : ""}</p>
          ${isTeacher && (message.categories?.length || audit.rationale) ? `<p class="msg-audit">${badge(message.audit_source || "screened", "quiet")} ${(message.categories || []).map((category) => badge(categoryLabel(category), message.urgent ? "bad" : "warn")).join(" ")} ${audit.rationale ? `<span>${esc(audit.rationale)}</span>` : ""}</p>` : ""}
        </article>`;
      }).join("")
    : `<p class="msg-empty">No messages yet. ${isTeacher ? "Say something you noticed." : "You can write first."}</p>`;

  return `<div class="msg-shell">
    <header class="head"><p class="k">messages · private</p><h1>${isTeacher ? "A word with a reader." : "A word with your steward."}</h1>
    <p class="lede">Private between the two of you. Every message is screened by Qwen, and the operator can read the thread. Nothing here is a grade.</p></header>
    ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
    ${notice ? `<p class="club-notice">${esc(notice)}</p>` : ""}
    <div class="msg-layout">
      <nav class="msg-people">${list}</nav>
      <section class="msg-panel">
        ${person ? `<header class="msg-panel-head"><h2>${esc(otherName)}</h2><span>${esc(person.sectionName || "")}</span></header>` : ""}
        <div class="msg-thread">${person ? thread : `<p class="msg-empty">Choose someone to write to.</p>`}</div>
        ${person ? `<form method="post" action="/message" class="msg-form">
          <input type="hidden" name="reader" value="${esc(selected.readerId)}">
          <input type="hidden" name="steward" value="${esc(selected.stewardId)}">
          <input type="hidden" name="section" value="${esc(selected.sectionId)}">
          <label class="door-field"><span>Write</span><textarea name="body" rows="3" maxlength="2000" required placeholder="Say what you noticed, or ask a question."></textarea></label>
          <div class="msg-form-row"><button class="act club-submit" type="submit">Send privately</button><span class="small">Qwen reads this before it lands.</span></div>
        </form>` : ""}
      </section>
    </div>
    <p class="small"><a class="pill" href="${isTeacher ? "/console" : "/profile"}">← ${isTeacher ? "console" : "your reading"}</a></p>
  </main>`;
}

export function operatorMessagesPage({ threads, error = "", notice = "" }) {
  const rows = threads.length
    ? threads.map((thread) => `<section class="msg-op-thread">
        <header><h3>${esc(thread.readerName)} ↔ ${esc(thread.stewardName)}</h3>
        <span>${thread.messages.length} message${thread.messages.length === 1 ? "" : "s"}${thread.urgent ? " · flagged" : ""}</span></header>
        ${thread.messages.map((message) => `<article class="msg-op-line ${message.urgent ? "urgent" : ""}">
          <p class="msg-body">${esc(message.body)}</p>
          <p class="msg-meta">${esc(message.sender_id === thread.readerId ? thread.readerName : thread.stewardName)} · ${esc(when(message.created_at))}${message.urgent ? ` · ${badge("urgent", "bad")}` : ""}</p>
          ${(message.categories || []).length ? `<p class="msg-audit">${(message.categories || []).map((category) => badge(categoryLabel(category), message.urgent ? "bad" : "warn")).join(" ")} ${esc(message.audit?.rationale || "")}</p>` : ""}
        </article>`).join("")}
      </section>`).join("")
    : `<p class="msg-empty">No private messages yet.</p>`;

  return `<div class="op-shell">
    <header class="op-head"><div><p class="k">operator · messages</p><h1>Every private thread.</h1>
      <p class="op-lede">Read-only. Messages are screened by Qwen before delivery; urgent flags are marked.</p></div>
      <nav class="op-nav"><a href="/operator">← operator</a></nav></header>
    ${error ? `<p class="op-alert bad">${esc(error)}</p>` : ""}
    ${notice ? `<p class="op-alert ok">${esc(notice)}</p>` : ""}
    <div class="msg-op-list">${rows}</div>
  </main>`;
}
