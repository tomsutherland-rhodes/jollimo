// THE OPERATOR PAGE — the whole shelf, in the paperwhite language.
const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));
const when = (iso) => { const date = new Date(iso); return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
const duration = (seconds) => { const h = Math.floor(seconds / 3600); const m = Math.floor((seconds % 3600) / 60); return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`; };
const mask = (value) => {
  const text = String(value || "");
  if (!text.includes("@")) return text;
  const [local, domain] = text.split("@");
  return `${local.slice(0, 1)}${"•".repeat(Math.max(2, local.length - 1))}@${domain}`;
};
const named = (person) => (person.name && person.name !== "a reader" ? person.name : `seat ${String(person.id || "").slice(0, 6)}`);
const codeOrName = (person) => String(person.code || "").trim() || named(person);
const initial = (person) => String(codeOrName(person) || "?").trim().slice(0, 1).toUpperCase();
const stat = (label, value, hint = "") => `<div class="op-stat"><p class="k">${esc(label)}</p><p class="op-number">${esc(value)}</p>${hint ? `<p class="op-hint">${esc(hint)}</p>` : ""}</div>`;
const badge = (text, kind = "") => `<span class="op-badge ${kind}">${esc(text)}</span>`;

const peopleRows = (people) => people.map((person) => {
  const state = person.archived ? badge("archived", "warn") : person.active ? badge("active", "ok") : badge("banned", "bad");
  const actions = person.operator
    ? badge("operator", "op")
    : person.archived
      ? `<form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="restore-reader"><input type="hidden" name="account" value="${esc(person.id)}"><button class="op-btn" type="submit">Restore reader</button></form>`
    : person.active
      ? `<form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="ban"><input type="hidden" name="account" value="${esc(person.id)}"><input name="reason" maxlength="80" placeholder="reason"><button class="op-btn" type="submit">Ban</button></form>
         <form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="reset-reader-password"><input type="hidden" name="account" value="${esc(person.id)}"><button class="op-btn" type="submit">New password</button></form>
         <form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="release-reader-devices"><input type="hidden" name="account" value="${esc(person.id)}"><button class="op-btn" type="submit">Release held</button></form>`
      : `<form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="unban"><input type="hidden" name="account" value="${esc(person.id)}"><button class="op-btn" type="submit">Unban</button></form>
         <form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="delete"><input type="hidden" name="account" value="${esc(person.id)}"><input name="confirm" maxlength="40" placeholder="type code"><label class="op-sub"><input type="checkbox" name="alsoBan" value="yes"> ban address</label><button class="op-btn danger" type="submit">Delete</button></form>`;
  return `<tr>
    <td class="op-check"><input type="checkbox" name="account" value="${esc(person.id)}" form="bulk" aria-label="select ${esc(codeOrName(person))}"></td>
    <td class="op-name"><span class="op-person"><span class="op-avatar" aria-hidden="true">${esc(initial(person))}</span><span class="op-person-text"><span class="op-person-name">${esc(mask(codeOrName(person)))}</span>${person.code && person.name && person.name !== "a reader" ? `<span class="op-sub">${esc(mask(person.name))}</span>` : (person.named ? "" : `<span class="op-sub">no pen name · joined ${esc(when(person.created))}</span>`)}</span></span></td>
    <td>${person.role === "pupil" ? "reader" : "Club Lead"}${person.operator ? " · operator" : ""}</td>
    <td class="op-groups">${esc(person.groups)}</td>
    <td>${state}${person.banReason ? `<span class="op-reason">${esc(person.banReason)}</span>` : ""}</td>
    <td class="op-actions">${actions}</td>
  </tr>`;
}).join("");

const banRows = (bans) => bans.length
  ? bans.map((ban) => `<tr><td class="op-name">${esc(String(ban.identifier).slice(0, 8))}…</td><td>${esc(ban.reason)}</td><td>${esc(when(ban.created_at))}</td><td><form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="revoke-ban"><input type="hidden" name="ban" value="${esc(ban.id)}"><button class="op-btn" type="submit">Revoke</button></form></td></tr>`).join("")
  : `<tr><td colspan="4" class="op-empty">No barred addresses.</td></tr>`;

export function operatorPage(data, { error = "", notice = "", claimUrl = "", claimEmailed = false, claimEmailError = "", temporaryPassword = "", q = "", filter = "", showAll = false, groupScope = "mine", view = "overview" } = {}) {
  const allPeople = [...(data.people || [])].sort((a, b) => Number(b.active) - Number(a.active) || String(a.name).localeCompare(String(b.name)));
  const term = String(q || "").toLowerCase();
  const filtered = allPeople.filter((person) => {
    if (filter === "active" && !(person.active && !person.archived)) return false;
    if (filter === "banned" && !(!person.active && !person.archived)) return false;
    if (filter === "archived" && !person.archived) return false;
    if (!term) return true;
    return codeOrName(person).toLowerCase().includes(term) || named(person).toLowerCase().includes(term) || (person.groups || "").toLowerCase().includes(term) || person.role.includes(term);
  });
  const shown = showAll ? filtered : filtered.slice(0, 18);
  const myClasses = data.classes.filter((row) => row.teacherId === data.operatorId);
  const scopedClasses = groupScope === "all" ? data.classes : myClasses;
  const activeClasses = scopedClasses.filter((row) => !row.archived && row.stewardActive);
  const legacyClasses = scopedClasses.filter((row) => !row.archived && !row.stewardActive);
  const archivedClasses = scopedClasses.filter((row) => row.archived);
  const groupToggle = groupScope === "all"
    ? `<a class="op-btn" href="/operator?view=clubs">← my Clubs (${myClasses.length})</a>`
    : `<a class="op-btn" href="/operator?view=clubs&groups=all">all Clubs (${data.stats.classes}) →</a>`;

  const requestRows = data.requests.length
    ? data.requests.map((request) => `<tr><td class="op-name">${esc(request.name)}<span class="op-sub">${esc(mask(request.contact))}</span></td><td>${esc(request.context)}<span class="op-sub">${esc(request.message)}</span></td><td><form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="create-seat"><input type="hidden" name="request" value="${esc(request.id)}"><button class="op-btn" type="submit">Create seat</button></form></td></tr>`).join("")
    : `<tr><td colspan="3" class="op-empty">No requests waiting.</td></tr>`;

  const classRows = activeClasses.length
    ? activeClasses.map((row) => `<tr><td class="op-name">${esc(row.name)}<span class="op-sub">${esc(mask(row.steward))}</span></td><td class="num">${row.readers}</td><td class="num">${row.clubs}</td></tr>`).join("")
    : `<tr><td colspan="3" class="op-empty">No active Clubs.</td></tr>`;
  const archivedClassRows = archivedClasses.length
    ? archivedClasses.map((row) => `<tr><td class="op-name">${esc(row.name)}</td><td>${esc(mask(row.steward))}</td><td class="num">${row.readers}</td><td><form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="restore-club"><input type="hidden" name="section" value="${esc(row.id)}"><button class="op-btn" type="submit">Restore Club</button></form></td></tr>`).join("")
    : `<tr><td colspan="4" class="op-empty">No archived Clubs.</td></tr>`;

  const clubRows = data.clubs.length
    ? data.clubs.map((row) => `<tr><td class="op-name">${esc(row.name)}</td><td>${esc(row.section)}</td><td class="num">${row.readers}</td><td>${esc(row.position)}</td></tr>`).join("")
    : `<tr><td colspan="4" class="op-empty">No circles yet.</td></tr>`;
  const archivedClubRows = (data.archivedClubs || []).length
    ? data.archivedClubs.map((row) => `<tr><td>${esc(row.name)}</td><td>${esc(row.section)}</td><td><form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="restore-circle"><input type="hidden" name="circle" value="${esc(row.id)}"><button class="op-btn" type="submit">Restore Circle</button></form></td></tr>`).join("")
    : `<tr><td colspan="3" class="op-empty">No archived Circles.</td></tr>`;

  const flagRows = data.flags.length
    ? data.flags.map((row) => `<tr class="${row.urgent ? "urgent" : ""}"><td>${badge((row.categories || []).map((category) => (category === "sexual" ? "adult" : category)).join(" · "), row.urgent ? "bad" : "warn")}${row.held ? badge(" held", "bad") : ""}<span class="op-sub">${esc(row.excerpt)}</span></td><td>${esc(named({ name: row.author }))}</td><td>${esc(when(row.when))}</td></tr>`).join("")
    : `<tr><td colspan="3" class="op-empty">No open flags.</td></tr>`;

  const eventRows = (limit) => data.events.slice(0, limit).map((row) => `<li><span class="op-when">${esc(when(row.at))}</span> ${badge(row.kind, "role")} ${esc(row.who)}${row.unit ? `<span class="op-sub">${esc(row.unit)}</span>` : ""}</li>`).join("");

  const statsRow = `<section class="op-stats">
    ${stat("readers", data.stats.pupils)}${stat("club leads", data.stats.stewards)}${stat("clubs", groupScope === "all" ? data.stats.classes : myClasses.length, groupScope === "all" ? `${myClasses.length} yours` : `${data.stats.classes} across the shelf`)}${stat("circles", data.stats.clubs)}${stat("annotations", data.stats.notes, data.stats.sharedNotes + " shared")}${stat("flags", data.stats.flagsOpen, data.stats.flagsUrgent + " urgent")}${stat("held", data.stats.heldNotes)}${stat("requests", data.stats.requests)}${stat("live", data.stats.activeSessions)}${stat("read today", duration(data.stats.secondsToday))}
  </section>`;

  const claimDelivery = claimUrl
    ? (claimEmailed
        ? ` <span class="op-sub">Emailed to the club lead.</span>`
        : ` <span class="op-sub">Not emailed${claimEmailError ? ` (${esc(claimEmailError)})` : ""} — send this link by hand.</span>`)
    : "";
  const alerts = `${error ? `<p class="op-alert bad">${esc(error)}</p>` : ""}${notice ? `<p class="op-alert ok">${esc(notice)}</p>` : ""}${claimUrl ? `<p class="op-alert ok">Claim link (once): <a href="${esc(claimUrl)}">${esc(claimUrl)}</a>${claimDelivery}</p>` : ""}${temporaryPassword ? `<p class="op-alert ok">Temporary password (shown once): <code>${esc(temporaryPassword)}</code></p>` : ""}`;

  const tabs = [
    ["overview", "Overview", "/operator"],
    ["people", "People", "/operator?view=people"],
    ["clubs", "Clubs", "/operator?view=clubs"],
    ["circles", "Circles", "/operator?view=circles"],
    ["flags", "Flags", "/operator?view=flags"],
    ["requests", "Requests", "/operator?view=requests"],
    ["activity", "Activity", "/operator?view=activity"],
  ];
  const deskNav = `<nav class="op-nav op-desk-nav" aria-label="Operator desk">${tabs.map(([key, label, href]) => `<a class="${view === key ? "on" : ""}" href="${href}">${label}</a>`).join("")}</nav>`;

  // ---- card fragments shared across views ----
  const newLeadCard = `<section class="op-card"><div class="op-card-head"><h2>New club lead</h2></div>
    <form method="post" action="/operator" class="op-form">
      <input type="hidden" name="action" value="create-club-lead">
      <label class="op-sub">Name<input name="name" maxlength="80" placeholder="Club lead name" required></label>
      <label class="op-sub">Email<input name="email" type="email" maxlength="160" placeholder="lead@example.com" required></label>
      <button class="op-btn" type="submit">Create club lead</button>
    </form>
    <p class="op-note">Creates a locked club-lead seat. Share the one-time claim link after it is created; they choose their own password.</p>
  </section>`;

  const seatRequestsCard = `<section class="op-card"><div class="op-card-head"><h2>Seat requests</h2><span>${data.requests.length}</span></div>
    <table class="op-table"><thead><tr><th>who</th><th>why</th><th></th></tr></thead><tbody>${requestRows}</tbody></table>
  </section>`;

  const deletionCard = (data.deletionRequests || []).length ? `<section class="op-card accent-bad"><div class="op-card-head"><h2>Deletion requests</h2><span>${data.deletionRequests.length}</span></div><table class="op-table"><thead><tr><th>reader</th><th>asked</th><th>steward</th><th>execute</th></tr></thead><tbody>${data.deletionRequests.map((row) => `<tr><td class="op-name"><a href="/reader-record?id=${esc(row.account_id)}">${esc(row.code || row.name)}</a></td><td>${esc(when(row.requested_at))}</td><td>${row.approvedBy ? `approved · ${esc(row.approvedBy)}` : "waiting for steward"}</td><td>${row.approvedBy ? `<form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="execute-deletion"><input type="hidden" name="account" value="${esc(row.account_id)}"><input name="confirm" maxlength="40" placeholder="type code" required><button class="op-btn danger" type="submit">Execute</button></form>` : ""}</td></tr>`).join("")}</tbody></table></section>` : "";

  const peopleCard = `<section class="op-card op-people">
    <div class="op-card-head"><h2>People</h2><span>${filtered.length} of ${allPeople.length}</span></div>
    <form method="get" action="/operator" class="op-filter">
      <input type="hidden" name="view" value="people">
      <input name="q" value="${esc(q)}" placeholder="search code, name or Club">
      <select name="filter"><option value=""${filter === "" ? " selected" : ""}>all</option><option value="active"${filter === "active" ? " selected" : ""}>active</option><option value="banned"${filter === "banned" ? " selected" : ""}>banned</option><option value="archived"${filter === "archived" ? " selected" : ""}>archived</option></select>
      <button class="op-btn" type="submit">Filter</button>
    </form>
    <form id="bulk" method="post" action="/operator" class="op-bulk">
      <input type="hidden" name="action" value="bulk-ban">
      <input name="reason" maxlength="120" placeholder="reason for the ban">
      <button class="op-btn danger" type="submit">Ban selected</button>
      <span class="op-hint">tick rows below</span>
    </form>
    <table class="op-table op-people-table"><thead><tr><th><input type="checkbox" aria-label="select all" onclick="document.querySelectorAll('input[name=account][form=bulk]').forEach(c=>c.checked=this.checked)"></th><th>name</th><th>role</th><th>group</th><th>state</th><th>act</th></tr></thead><tbody>${peopleRows(shown) || `<tr><td colspan="6" class="op-empty">Nobody matches.</td></tr>`}</tbody></table>
    ${!showAll && filtered.length > shown.length ? `<p class="op-more"><a href="/operator?view=people&q=${encodeURIComponent(q)}&filter=${encodeURIComponent(filter)}&show=all">show all ${filtered.length}</a></p>` : ""}
    <p class="op-note">A ban bars the address itself: no sign-in, no join, and no new Club Lead seat. It survives deletion. Delete removes the account; tick “ban address” to do both.</p>
  </section>`;

  const clubsCard = `<section class="op-card"><div class="op-card-head"><h2>${groupScope === "all" ? "All Clubs" : "Your Clubs"}</h2><span>${activeClasses.length}</span></div>
    <p class="op-note">${groupScope === "all" ? `Every Club in Jollimo. ${myClasses.length} belong to you.` : `You own ${myClasses.length} of ${data.stats.classes} Clubs in Jollimo.`} ${groupToggle}</p>
    <table class="op-table"><thead><tr><th>Club</th><th class="num">readers</th><th class="num">circles</th></tr></thead><tbody>${classRows}</tbody></table>
    ${legacyClasses.length ? `<details class="op-more"><summary>${legacyClasses.length} inactive Clubs</summary><table class="op-table"><tbody>${legacyClasses.map((row) => `<tr><td>${esc(row.name)}</td><td>${esc(mask(row.steward))}</td><td class="num">${row.readers}</td></tr>`).join("")}</tbody></table></details>` : ""}
  </section>`;

  const archivedClubsCard = `<section class="op-card"><div class="op-card-head"><h2>Archived Clubs</h2><span>${archivedClasses.length}</span></div>
    <table class="op-table"><thead><tr><th>Club</th><th>Club Lead</th><th class="num">readers</th><th></th></tr></thead><tbody>${archivedClassRows}</tbody></table>
  </section>`;

  const circlesCard = `<section class="op-card"><div class="op-card-head"><h2>Circles</h2><span>${data.clubs.length}</span></div>
    <table class="op-table"><thead><tr><th>circle</th><th>Club</th><th class="num">readers</th><th>board</th></tr></thead><tbody>${clubRows}</tbody></table>
  </section>`;

  const archivedCirclesCard = `<section class="op-card"><div class="op-card-head"><h2>Archived Circles</h2><span>${(data.archivedClubs || []).length}</span></div>
    <table class="op-table"><thead><tr><th>Circle</th><th>Club</th><th></th></tr></thead><tbody>${archivedClubRows}</tbody></table>
  </section>`;

  const flagsCard = `<section class="op-card"><div class="op-card-head"><h2>Flags</h2><span>${data.stats.flagsUrgent} urgent · ${data.stats.heldNotes} held</span></div>
    <table class="op-table"><thead><tr><th>category</th><th>reader</th><th>when</th></tr></thead><tbody>${flagRows}</tbody></table>
  </section>`;

  const bansCard = `<section class="op-card"><div class="op-card-head"><h2>Barred addresses</h2><span>${(data.bans || []).length} open</span></div>
    <table class="op-table"><thead><tr><th>address</th><th>reason</th><th>since</th><th></th></tr></thead><tbody>${banRows(data.bans || [])}</tbody></table>
    <p class="op-note">Bans are by address hash, not by account. Deleting the account does not lift the ban.</p>
  </section>`;

  const activityCard = `<section class="op-card"><div class="op-card-head"><h2>Recent activity</h2><span>last ${Math.min(30, data.events.length)}</span></div><ul class="op-events">${eventRows(30) || `<li class="op-empty">No events.</li>`}</ul></section>`;

  let body = "";
  if (view === "people") {
    body = peopleCard;
  } else if (view === "clubs") {
    body = `<div class="op-col">${clubsCard}${archivedClubsCard}</div>`;
  } else if (view === "circles") {
    body = `<div class="op-col">${circlesCard}${archivedCirclesCard}</div>`;
  } else if (view === "flags") {
    body = `<div class="op-col">${flagsCard}${bansCard}</div>`;
  } else if (view === "requests") {
    body = `<div class="op-col">${deletionCard}${seatRequestsCard}${newLeadCard}</div>`;
  } else if (view === "activity") {
    body = `<div class="op-col">${activityCard}</div>`;
  } else {
    body = `${statsRow}
      <div class="op-overview">
        <div class="op-col">${deletionCard}${flagsCard}</div>
        <div class="op-col">${newLeadCard}${seatRequestsCard}</div>
      </div>
      ${activityCard}`;
  }

  return `<div class="op-shell">
    <header class="op-hero">
      <div class="op-hero-copy">
        <p class="k">operator · Tom</p>
        <h1>Everything<br>on the shelf.</h1>
        <p class="op-lede">Every Club, Circle, flag, request and account. Create a club lead seat, ban an address, or delete an account. All three are logged.</p>
      </div>
      <div class="op-hero-side">
        <nav class="op-nav"><a href="/operator-leads">Club leads</a><a href="/operator-messages">Messages</a><a href="/review">Review</a><a href="/console">Console</a><a href="/">Shelf</a></nav>
        <p class="op-note">Only you can open this page. Nothing here is visible to readers.</p>
      </div>
    </header>
    ${alerts}
    ${deskNav}
    ${body}
  </div>`;
}
