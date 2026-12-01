// THE OPERATOR PAGE — a dashboard, not a dump.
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

const stat = (label, value, hint = "") => `<div class="op-stat"><p class="k">${esc(label)}</p><p class="op-number">${esc(value)}</p>${hint ? `<p class="op-hint">${esc(hint)}</p>` : ""}</div>`;
const badge = (text, kind = "") => `<span class="op-badge ${kind}">${esc(text)}</span>`;

const peopleRows = (people) => people.map((person) => {
  const isOperator = person.operator;
  const state = person.active ? badge("active", "ok") : badge("banned", "bad");
  const actions = isOperator
    ? badge("operator", "op")
    : person.active
      ? `<form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="ban"><input type="hidden" name="account" value="${esc(person.id)}"><input name="reason" maxlength="80" placeholder="reason"><button class="op-btn" type="submit">Ban</button></form>`
      : `<form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="unban"><input type="hidden" name="account" value="${esc(person.id)}"><button class="op-btn" type="submit">Unban</button></form>
         <form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="delete"><input type="hidden" name="account" value="${esc(person.id)}"><input name="confirm" maxlength="40" placeholder="type name"><button class="op-btn danger" type="submit">Delete</button></form>`;
  return `<tr>
    <td class="op-name">${esc(mask(named(person)))}${person.named ? "" : `<span class="op-sub">no pen name · joined ${esc(when(person.created))}</span>`}</td>
    <td>${person.role === "pupil" ? "reader" : "steward"}${person.operator ? " · operator" : ""}</td>
    <td class="op-groups">${esc(person.groups)}</td>
    <td>${state}${person.banReason ? `<span class="op-reason">${esc(person.banReason)}</span>` : ""}</td>
    <td class="op-actions">${actions}</td>
  </tr>`;
}).join("");

export function operatorPage(data, { error = "", notice = "", claimUrl = "", q = "", filter = "", showAll = false } = {}) {
  const allPeople = [...(data.people || [])].sort((a, b) => Number(b.active) - Number(a.active) || String(a.name).localeCompare(String(b.name)));
  const term = String(q || "").toLowerCase();
  const filtered = allPeople.filter((person) => {
    if (filter === "active" && !person.active) return false;
    if (filter === "banned" && person.active) return false;
    if (!term) return true;
    return named(person).toLowerCase().includes(term) || (person.groups || "").toLowerCase().includes(term) || person.role.includes(term);
  });
  const shown = showAll ? filtered : filtered.slice(0, 15);
  const activeClasses = data.classes.filter((row) => row.stewardActive);
  const legacyClasses = data.classes.filter((row) => !row.stewardActive);

  const requestRows = data.requests.length
    ? data.requests.map((request) => `<tr>
        <td class="op-name">${esc(request.name)}<span class="op-sub">${esc(mask(request.contact))}</span></td>
        <td>${esc(request.context)}<span class="op-sub">${esc(request.message)}</span></td>
        <td>${esc(when(request.created))}</td>
        <td><form method="post" action="/operator" class="op-inline"><input type="hidden" name="action" value="create-seat"><input type="hidden" name="request" value="${esc(request.id)}"><button class="op-btn" type="submit">Create seat</button></form></td>
      </tr>`).join("")
    : `<tr><td colspan="4" class="op-empty">No requests waiting.</td></tr>`;

  const classRows = activeClasses.length
    ? activeClasses.map((row) => `<tr><td class="op-name">${esc(row.name)}</td><td>${esc(mask(row.steward))}</td><td class="num">${row.readers}</td><td class="num">${row.clubs}</td><td class="num">${row.flags || 0}</td></tr>`).join("")
    : `<tr><td colspan="5" class="op-empty">No active reading groups.</td></tr>`;

  const clubRows = data.clubs.length
    ? data.clubs.map((row) => `<tr><td class="op-name">${esc(row.name)}</td><td>${esc(row.section)}</td><td>${esc(mask(row.steward))}</td><td class="num">${row.readers}</td><td>${esc(row.position)}</td></tr>`).join("")
    : `<tr><td colspan="5" class="op-empty">No clubs yet.</td></tr>`;

  const flagRows = data.flags.length
    ? data.flags.map((row) => `<tr class="${row.urgent ? "urgent" : ""}"><td>${badge(row.categories.join(" · "), row.urgent ? "bad" : "warn")}${row.held ? badge(" held", "bad") : ""}</td><td class="op-excerpt">${esc(row.excerpt)}</td><td>${esc(named({ name: row.author }))}${row.unit ? `<span class="op-sub">${esc(row.unit)}</span>` : ""}</td><td>${esc(when(row.when))}</td></tr>`).join("")
    : `<tr><td colspan="4" class="op-empty">No open flags.</td></tr>`;

  const eventRows = data.events.slice(0, 15).map((row) => `<li><span class="op-when">${esc(when(row.at))}</span> ${badge(row.kind, "role")} ${esc(row.who)}${row.unit ? `<span class="op-sub">${esc(row.unit)}</span>` : ""}</li>`).join("");

  return `<div class="op-shell">
    <header class="op-head">
      <div><p class="k">operator · Tom</p><h1>Everything on the shelf.</h1>
      <p class="op-lede">Every group, club, flag, request and account. Two acts only — create a steward seat, and ban or delete an account. Both are logged.</p></div>
      <nav class="op-nav"><a href="/console">console</a><a href="/clubs">clubs</a><a href="/club-board">board</a><a href="/">shelf</a></nav>
    </header>
    ${error ? `<p class="op-alert bad">${esc(error)}</p>` : ""}
    ${notice ? `<p class="op-alert ok">${esc(notice)}</p>` : ""}
    ${claimUrl ? `<p class="op-alert ok">Claim link (once): <a href="${esc(claimUrl)}">${esc(claimUrl)}</a></p>` : ""}

    <section class="op-stats">
      ${stat("readers", data.stats.pupils)}
      ${stat("stewards", data.stats.stewards)}
      ${stat("groups", data.stats.classes)}
      ${stat("clubs", data.stats.clubs)}
      ${stat("notes", data.stats.notes, data.stats.sharedNotes + " shared")}
      ${stat("flags", data.stats.flagsOpen, data.stats.flagsUrgent + " urgent")}
      ${stat("held", data.stats.heldNotes)}
      ${stat("requests", data.stats.requests)}
      ${stat("live sessions", data.stats.activeSessions)}
      ${stat("read today", duration(data.stats.secondsToday))}
    </section>

    <div class="op-columns">
      <div class="op-col">
        <section class="op-card">
          <div class="op-card-head"><h2>Seat requests</h2><span>${data.requests.length} waiting</span></div>
          <table class="op-table"><thead><tr><th>who</th><th>why</th><th>asked</th><th></th></tr></thead><tbody>${requestRows}</tbody></table>
        </section>

        <section class="op-card">
          <div class="op-card-head"><h2>Flags</h2><span>${data.stats.flagsUrgent} urgent · ${data.stats.heldNotes} held</span></div>
          <table class="op-table"><thead><tr><th>category</th><th>excerpt</th><th>reader</th><th>when</th></tr></thead><tbody>${flagRows}</tbody></table>
        </section>

        <section class="op-card">
          <div class="op-card-head"><h2>Active groups</h2><span>${activeClasses.length}</span></div>
          <table class="op-table"><thead><tr><th>group</th><th>steward</th><th class="num">readers</th><th class="num">clubs</th><th class="num">flags</th></tr></thead><tbody>${classRows}</tbody></table>
          ${legacyClasses.length ? `<details class="op-more"><summary>${legacyClasses.length} inactive groups</summary><table class="op-table"><tbody>${legacyClasses.map((row) => `<tr><td>${esc(row.name)}</td><td>${esc(mask(row.steward))}</td><td class="num">${row.readers}</td></tr>`).join("")}</tbody></table></details>` : ""}
        </section>
      </div>

      <div class="op-col">
        <section class="op-card">
          <div class="op-card-head"><h2>People</h2><span>${filtered.length} of ${allPeople.length}</span></div>
          <form method="get" action="/operator" class="op-filter">
            <input name="q" value="${esc(q)}" placeholder="search name or group">
            <select name="filter"><option value=""${filter === "" ? " selected" : ""}>all</option><option value="active"${filter === "active" ? " selected" : ""}>active</option><option value="banned"${filter === "banned" ? " selected" : ""}>banned</option></select>
            <button class="op-btn" type="submit">Filter</button>
          </form>
          <table class="op-table"><thead><tr><th>name</th><th>role</th><th>group</th><th>state</th><th>act</th></tr></thead><tbody>${peopleRows(shown) || `<tr><td colspan="5" class="op-empty">Nobody matches.</td></tr>`}</tbody></table>
          ${!showAll && filtered.length > shown.length ? `<p class="op-more"><a href="/operator?q=${encodeURIComponent(q)}&filter=${encodeURIComponent(filter)}&show=all">show all ${filtered.length}</a></p>` : ""}
          <p class="op-note">A ban closes every session and refuses login. A delete is permanent and requires the name typed exactly. The operator cannot be banned or deleted.</p>
        </section>

        <section class="op-card">
          <div class="op-card-head"><h2>Clubs</h2><span>${data.clubs.length}</span></div>
          <table class="op-table"><thead><tr><th>club</th><th>group</th><th>steward</th><th class="num">readers</th><th>board</th></tr></thead><tbody>${clubRows}</tbody></table>
        </section>

        <section class="op-card">
          <div class="op-card-head"><h2>Recent activity</h2><span>last 15</span></div>
          <ul class="op-events">${eventRows || `<li class="op-empty">No events.</li>`}</ul>
        </section>
      </div>
    </div>
  </div>`;
}
