// Operator-only: how the other club leads are using their Clubs.
const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const when = (iso) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
const ago = (iso) => {
  if (!iso) return "never";
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / 1440)}d ago`;
};
const EVENT_LABELS = {
  login: "signed in",
  "reader-view": "opened a reader page",
  "operator-view": "opened the operator desk",
  "section-created": "created a Club",
  "section-deleted": "deleted a Club",
  "section-archived": "archived a Club",
  "circle-archived": "archived a Circle",
  "reader-archived": "archived a Reader",
  "operator-reader-restored": "operator restored a Reader",
  "operator-club-restored": "operator restored a Club",
  "operator-circle-restored": "operator restored a Circle",
  "operator-seat-created": "operator created a seat",
  "operator-club-lead-created": "operator created a club lead",
  "operator-password-reset": "operator reset a password",
  "operator-devices-released": "operator released held devices",
  assignment: "set a reading",
  note: "wrote an annotation",
  vote: "voted on an annotation",
  "note-comment": "replied to an annotation",
  review: "reviewed a flag",
  "qwen-review": "AI review",
  chat: "used Club chat",
  "chat-held": "had a chat message held",
  "chat-paused": "paused Club chat",
  "safety-announcement": "posted a safety announcement",
  "reader-debug": "viewed reader debug",
};
const label = (kind) => EVENT_LABELS[kind] || String(kind || "activity").replace(/[-_]/g, " ");

function leadCard(lead, rangeDays) {
  const c = lead.counts || {};
  const rooms = lead.rooms?.length
    ? lead.rooms.map((room) => `<a href="/operator?q=${encodeURIComponent(room.name)}">${esc(room.name)}</a> <span class="small">${room.readers} reader${room.readers === 1 ? "" : "s"}</span>`).join(" · ")
    : '<span class="small">No Clubs</span>';
  const recent = lead.recent?.length
    ? `<ol class="lead-activity">${lead.recent.map((event) => `<li><span>${esc(when(event.at))}</span><strong>${esc(label(event.kind))}</strong>${event.unit ? `<em>${esc(event.unit)}</em>` : ""}</li>`).join("")}</ol>`
    : `<p class="small">No recorded activity in the last ${rangeDays} days.</p>`;
  return `<details class="lead-card"${lead.active ? "" : " data-inactive=\"1\""}>
    <summary>
      <span class="lead-summary-main">
        <strong>${esc(lead.name)}</strong>
        ${lead.active ? '<span class="op-badge ok">active</span>' : '<span class="op-badge bad">inactive</span>'}
        <span class="small">${esc(lead.email || "no email on record")}</span>
      </span>
      <span class="lead-summary-facts">
        <span><b>${lead.rooms?.length || 0}</b> Clubs · <b>${lead.readers || 0}</b> readers</span>
        <span>last active <b>${esc(ago(lead.lastActive))}</b></span>
      </span>
    </summary>
    <div class="lead-body">
      <div class="lead-meta">
        <p><span class="k">Last sign-in</span> ${esc(lead.lastLogin ? when(lead.lastLogin) : "never recorded")}</p>
        <p><span class="k">Active sessions</span> ${lead.activeSessions || 0}</p>
        <p><span class="k">Joined</span> ${esc(when(lead.created))}</p>
        <p><span class="k">Clubs</span> ${rooms}</p>
      </div>
      <div class="lead-counts">
        <div><strong>${c.assignments || 0}</strong><span>assignments</span></div>
        <div><strong>${c.messagesSent || 0}</strong><span>messages sent</span></div>
        <div><strong>${c.messagesReceived || 0}</strong><span>messages received</span></div>
        <div><strong>${c.heldMessages || 0}</strong><span>held messages</span></div>
        <div><strong>${c.reviews || 0}</strong><span>flags reviewed</span></div>
        <div><strong>${c.logins || 0}</strong><span>sign-ins</span></div>
        <div><strong>${c.notes || 0}</strong><span>annotations</span></div>
        <div><strong>${c.sharedNotes || 0}</strong><span>shared annotations</span></div>
      </div>
      ${(c.heldMessages || c.urgentMessages) ? `<p class="lead-warning">Moderation attention: ${c.heldMessages || 0} held message${c.heldMessages === 1 ? "" : "s"}, ${c.urgentMessages || 0} urgent message${c.urgentMessages === 1 ? "" : "s"} in the last ${rangeDays} days.</p>` : ""}
      <div class="lead-links"><a href="/operator-messages?q=${encodeURIComponent(lead.name)}">Inspect messages →</a><a href="/operator">Back to operator desk</a></div>
      <div><p class="k">Recent behaviour · last ${rangeDays} days</p>${recent}</div>
    </div>
  </details>`;
}

export function operatorLeadsView({ data }) {
  const leads = data.leads || [];
  const active = leads.filter((lead) => lead.active).length;
  const rooms = leads.reduce((sum, lead) => sum + (lead.rooms?.length || 0), 0);
  const readers = leads.reduce((sum, lead) => sum + (lead.readers || 0), 0);
  const messages = leads.reduce((sum, lead) => sum + (lead.counts?.messagesSent || 0), 0);
  return `<style>
    .lead-list{display:grid;gap:14px;margin-top:22px}
    .lead-card{border:1px solid var(--rule,rgba(20,18,14,.15));border-radius:14px;background:var(--paper-2,#fffdf8);overflow:hidden}
    .lead-card>summary{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 18px;cursor:pointer;list-style:none}
    .lead-card>summary::-webkit-details-marker{display:none}
    .lead-card>summary::after{content:"+";font-size:18px;color:var(--muted)}
    .lead-card[open]>summary::after{content:"–"}
    .lead-summary-main{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
    .lead-summary-main strong{font-family:"Iowan Old Style",Palatino,Georgia,serif;font-size:22px;font-weight:400}
    .lead-summary-facts{display:flex;gap:16px;flex-wrap:wrap;color:var(--muted);font:11px/1.4 ui-sans-serif,system-ui,sans-serif;text-align:right}
    .lead-body{padding:0 18px 18px;border-top:1px solid var(--rule)}
    .lead-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 18px;padding-top:14px;font:13px/1.5 ui-sans-serif,system-ui,sans-serif}
    .lead-meta p{margin:0;color:var(--muted)}
    .lead-meta .k,.lead-body .k{display:block;margin:0 0 2px;color:var(--brass);font-size:11px;letter-spacing:.12em;text-transform:uppercase}
    .lead-counts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:18px 0}
    .lead-counts div{border-top:1px solid var(--rule);padding-top:8px}
    .lead-counts strong{display:block;font:400 24px/1 "Iowan Old Style",Palatino,Georgia,serif}
    .lead-counts span{font:11px/1.3 ui-sans-serif,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
    .lead-warning{padding:9px 11px;border-left:2px solid var(--brass);background:rgba(130,84,31,.08);font:12px/1.5 ui-sans-serif,system-ui,sans-serif}
    .lead-links{display:flex;gap:16px;margin:14px 0;font:11px/1.4 ui-sans-serif,system-ui,sans-serif}
    .lead-links a{text-decoration:none;border-bottom:1px solid var(--rule)}
    .lead-activity{list-style:none;margin:6px 0 0;padding:0;border-top:1px solid var(--rule)}
    .lead-activity li{display:grid;grid-template-columns:150px 1fr;gap:10px;padding:8px 0;border-bottom:1px solid var(--rule);font:12px/1.4 ui-sans-serif,system-ui,sans-serif}
    .lead-activity li span{color:var(--muted)}
    .lead-activity em{grid-column:2;color:var(--muted);font-style:normal;font-size:11px}
    @media(max-width:720px){.lead-card>summary{align-items:flex-start;flex-direction:column}.lead-summary-facts{text-align:left}.lead-counts{grid-template-columns:repeat(2,minmax(0,1fr))}.lead-meta{grid-template-columns:1fr}.lead-activity li{grid-template-columns:1fr;gap:2px}.lead-activity em{grid-column:1}}
  </style>
  <div class="op-shell">
    <header class="op-hero">
      <div class="op-hero-copy">
        <p class="k">operator · club leads</p>
        <h1>Who is in<br>the Club?</h1>
        <p class="op-lede">The other club leads, their Clubs and their behaviour over the last ${Number(data.rangeDays) || 30} days. Private message bodies are not reproduced here; use “Inspect messages” for the audited threads.</p>
      </div>
      <div class="op-hero-side">
        <nav class="op-nav"><a href="/operator">Operator</a><a class="on" href="/operator-leads">Club leads</a><a href="/operator-messages">Messages</a><a href="/review">Review</a><a href="/console">Console</a><a href="/">Shelf</a></nav>
        <p class="op-note">Operator-only. Nothing on this page is visible to club leads or readers.</p>
      </div>
    </header>
    <section class="op-stats">
      <div class="op-stat"><p class="k">club leads</p><p class="op-number">${leads.length}</p><p class="op-hint">${active} active</p></div>
      <div class="op-stat"><p class="k">clubs</p><p class="op-number">${rooms}</p></div>
      <div class="op-stat"><p class="k">readers</p><p class="op-number">${readers}</p></div>
      <div class="op-stat"><p class="k">messages sent</p><p class="op-number">${messages}</p><p class="op-hint">last ${Number(data.rangeDays) || 30} days</p></div>
    </section>
    <div class="lead-list">
      ${leads.length ? leads.map((lead) => leadCard(lead, Number(data.rangeDays) || 30)).join("") : '<p class="op-empty">No other club leads yet.</p>'}
    </div>
  </div>`;
}
