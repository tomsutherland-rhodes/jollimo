// ONE READER, EXPLODED — habits, reading, every annotation, moderation state.
import { pasteCueHtml } from "./paste-origin.mjs";

const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));
const when = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
const ago = (iso) => {
  if (!iso) return "never";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
};
const mins = (seconds) => Math.round((Number(seconds) || 0) / 60);
const badge = (text, kind = "") => `<span class="rd-badge ${kind}">${esc(text)}</span>`;

export function readerDetailView(data) {
  const stat = (label, value, hint = "") => `<div class="rd-stat"><p class="k">${esc(label)}</p><p class="rd-number">${esc(value)}</p>${hint ? `<p class="rd-hint">${esc(hint)}</p>` : ""}</div>`;

  const unitRows = data.units.length
    ? data.units.map((unit) => `<tr>
        <td class="rd-name">${esc(unit.label || unit.unit)}</td>
        <td>${badge(unit.state || "not started", unit.state === "complete" ? "ok" : unit.state === "needs a note" ? "warn" : "")}</td>
        <td class="num">${unit.cleared}/${unit.leaves}</td>
        <td class="num">${mins(unit.seconds)}m</td>
        <td class="num">${unit.remaining ? mins(unit.remaining) + "m left" : "—"}</td>
      </tr>`).join("")
    : `<tr><td colspan="5" class="rd-empty">Nothing opened yet.</td></tr>`;

  const shelfRows = data.shelf.length
    ? data.shelf.map((book) => `<tr><td class="rd-name">${esc(book.title)}</td><td class="num">${book.chapters}</td><td class="num">${Math.round(book.progress * 100)}%</td><td class="num">${book.minutes}m</td></tr>`).join("")
    : "";

  const groups = new Map();
  for (const note of data.notes) {
    if (note.parent_id) continue;
    const key = note.unit || "unknown";
    const list = groups.get(key) || [];
    list.push(note);
    groups.set(key, list);
  }
  const annotations = groups.size
    ? [...groups.entries()].map(([unit, notes]) => `<section class="rd-unit">
        <div class="rd-unit-head"><h3>${esc(notes[0].where || unit)}</h3><span>${notes.length} note${notes.length === 1 ? "" : "s"}</span></div>
        ${notes.map((note) => `<article class="rd-note ${note.held ? "held" : ""}" id="note-${esc(note.id)}">
          ${note.quote ? `<p class="rd-quote">“${esc(note.quote)}”</p>` : ""}
          <p class="rd-body">${esc(note.body)}</p>
          ${pasteCueHtml(note.pasteCue)}
          <p class="rd-meta">${badge(note.tag || "observation")}${note.subtype ? ` ${badge(note.subtype)}` : ""} ${note.shared ? badge("shared", "ok") : badge("private")} ${note.held ? badge("held from group", "bad") : ""} <span>${esc(when(note.created_at || note.created))}</span></p>
          ${(data.noteReplies?.[note.id] || []).map((reply) => `<div class="rd-reply"><p class="rd-reply-body">${esc(reply.body)}</p>${pasteCueHtml(reply.pasteCue)}<p class="rd-reply-meta">${esc(reply.penName || "a reader")} · ${esc(when(reply.created_at))}</p></div>`).join("")}
          ${note.shared && !note.held ? `<details class="note-comment"><summary>Reply publicly</summary>
            <form method="post" action="/note-reply" class="note-comment-form" data-paste-origin>
              <input type="hidden" name="note" value="${esc(note.id)}">
              <label class="door-field"><span>Reply</span><textarea name="body" rows="2" maxlength="1000" required placeholder="Reply to this annotation for the group."></textarea></label>
              <button class="act small" type="submit">Post reply</button>
            </form>
          </details>` : note.shared ? "" : `<p class="rd-private">Private note — no public thread.</p>`}
        </article>`).join("")}
      </section>`).join("")
    : `<p class="rd-empty">No notes yet.</p>`;

  const events = data.events.length
    ? data.events.map((event) => `<li><span class="rd-when">${esc(when(event.at))}</span> ${badge(event.kind)} ${esc(event.unit || "")}</li>`).join("")
    : `<li class="rd-empty">No activity.</li>`;

  return `<div class="reader-shell">
    <header class="rd-head">
      <p class="k">reader · ${esc(data.group || "group")}</p>
      <h1>${esc(data.penName || "Reader")}</h1>
      <p class="rd-sub">${esc(data.code || "—")} · ${data.archived ? "archived" : data.active ? "active" : "banned"} · joined ${esc(when(data.memberSince))} · last seen ${esc(ago(data.lastSeen))}</p>
      <p class="rd-links"><a class="pill" href="console">← console</a> <a class="pill" href="/messages?reader=${esc(data.id)}&section=${esc(data.sectionId)}">Message</a> <a class="pill" href="/review">review flags</a></p>
      ${data.archived ? `<p class="club-notice">This reader is archived. Their reading and annotations are retained for the Operator.</p>` : `<details class="rd-archive"><summary>Archive this reader</summary>
        <form method="post" action="/reader-archive">
          <input type="hidden" name="account" value="${esc(data.id)}">
          <label class="door-field"><span>Type the reader's user code to confirm</span><input name="confirm" maxlength="80" required autocomplete="off" placeholder="${esc(data.code && data.code !== "—" ? data.code : data.penName)}"></label>
          <p class="small">A club lead removes them from your Club only; the account and other classes are not changed. An operator archive also stops sign-in; reading, annotations and messages are kept for the Operator until erasure.</p>
          <button class="act danger" type="submit">Archive reader</button>
        </form>
      </details>`}
      ${data.pendingDeletion ? `<p class="club-notice">This reader has requested deletion (${esc(when(data.pendingDeletion.requested_at))}). Deleting their reading below will also close the request.</p>` : ""}
    </header>

    <section class="rd-stats">
      ${stat("this week", mins(data.weekSeconds) + "m", "reading time")}
      ${stat("today", mins(data.todaySeconds) + "m")}
      ${stat("notes", data.notes.length, data.sharedCount + " shared")}
      ${stat("chapters", data.units.length)}
      ${stat("last seen", ago(data.lastSeen))}
    </section>

    <div class="rd-columns">
      <div class="rd-col">
        <section class="rd-card">
          <div class="rd-card-head"><h2>Reading habits</h2><span>${mins(data.totalSeconds)}m total</span></div>
          <table class="rd-table"><thead><tr><th>chapter</th><th>state</th><th class="num">blocks</th><th class="num">time</th><th class="num">left</th></tr></thead><tbody>${unitRows}</tbody></table>
        </section>

        ${shelfRows ? `<section class="rd-card"><div class="rd-card-head"><h2>Books read</h2><span>${data.shelf.length}</span></div><table class="rd-table"><thead><tr><th>book</th><th class="num">chapters</th><th class="num">progress</th><th class="num">minutes</th></tr></thead><tbody>${shelfRows}</tbody></table></section>` : ""}

        <section class="rd-card"><div class="rd-card-head"><h2>Recent activity</h2><span>last 12</span></div><ul class="rd-events">${events}</ul></section>
      </div>

      <div class="rd-col rd-col-notes">
        <section class="rd-card">
          <div class="rd-card-head"><h2>Annotations and comments</h2><span>${data.notes.length}</span></div>
          <div class="rd-notes">${annotations}</div>
        </section>

        <section class="rd-card danger-card">
          <div class="rd-card-head"><h2>Approve deletion request</h2></div>
          <p class="rd-note">This does not delete anything. It records your approval; the operator executes the deletion. The reader's request must already be open.</p>
          <form method="post" action="delete-reading" class="rd-form">
            <input type="hidden" name="account" value="${esc(data.id)}">
        <label class="rd-check"><input type="checkbox" name="confirm" value="yes" required> Yes, approve deleting ${esc(data.code && data.code !== "—" ? data.code : (data.penName || "this reader"))}'s account and all its data</label>
            <button class="act danger" type="submit">Approve for operator</button>
          </form>
        </section>
      </div>
    </div>
  </div>`;
}
