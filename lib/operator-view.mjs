// THE OPERATOR PAGE — everything on one screen, and nothing done without a record.
const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));
const when = (iso) => { const date = new Date(iso); return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
const duration = (seconds) => `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;

const peopleRows = (people = []) => people.map((person) => {
  const state = person.active ? "active" : "banned" + (person.banReason ? " · " + esc(person.banReason) : "");
  const actions = person.operator ? "" : person.active
    ? '<form method="post" action="/operator" class="inline"><input type="hidden" name="action" value="ban"><input type="hidden" name="account" value="' + esc(person.id) + '"><input name="reason" maxlength="120" placeholder="why" style="width:90px"><button class="ghost" type="submit">Ban</button></form>'
    : '<form method="post" action="/operator" class="inline"><input type="hidden" name="action" value="unban"><input type="hidden" name="account" value="' + esc(person.id) + '"><button class="ghost" type="submit">Unban</button></form> ' +
      '<form method="post" action="/operator" class="inline"><input type="hidden" name="action" value="delete"><input type="hidden" name="account" value="' + esc(person.id) + '"><input name="confirm" maxlength="40" placeholder="type name" style="width:90px"><button class="ghost" type="submit">Delete</button></form>';
  return "<tr><td>" + esc(person.name) + "</td><td>" + person.role + (person.operator ? " · operator" : person.steward ? " · steward" : "") + "</td><td>" + esc(person.groups) + "</td><td>" + state + "</td><td>" + actions + "</td></tr>";
}).join("");

const peopleTable = (people) => "<section class=\"card\"><h2 class=\"k\">people · ban or delete</h2><table class=\"op-table\"><thead><tr><th>name</th><th>role</th><th>group</th><th>state</th><th>act</th></tr></thead><tbody>" + peopleRows(people) + "</tbody></table><p class=\"small\">A ban closes every session immediately and refuses login. A delete is permanent; the name must be typed exactly. The operator cannot be banned or deleted.</p></section>";
export function operatorPage(data, { error = "", notice = "", claimUrl = "" } = {}) {
  const stat = (label, value) => `<div class="op-stat"><p class="k">${esc(label)}</p><p class="op-number">${esc(value)}</p></div>`;
  const requestRows = data.requests.length
    ? data.requests.map((request) => `
      <tr>
        <td>${esc(request.name)}<br><span class="small">${esc(request.contact)}</span></td>
        <td>${esc(request.context)}<br><span class="small">${esc(request.message)}</span></td>
        <td>${esc(when(request.created))}</td>
        <td><form method="post" action="/operator" class="inline">
          <input type="hidden" name="action" value="create-seat">
          <input type="hidden" name="request" value="${esc(request.id)}">
          <button class="act" type="submit">Create the seat</button>
        </form></td>
      </tr>`).join("")
    : `<tr><td colspan="4" class="small">No requests waiting.</td></tr>`;

  const classRows = data.classes.length
    ? data.classes.map((row) => `<tr>
        <td>${esc(row.name)}</td>
        <td>${esc(row.steward)}${row.stewardActive ? "" : ' <span class="small">(inactive)</span>'}</td>
        <td>${row.readers}</td><td>${row.clubs}</td><td>${row.flags}</td>
      </tr>`).join("")
    : `<tr><td colspan="5" class="small">No classes.</td></tr>`;

  const clubRows = data.clubs.length
    ? data.clubs.map((row) => `<tr><td>${esc(row.name)}</td><td>${esc(row.section)}</td><td>${esc(row.steward)}</td><td>${row.readers}</td><td>${esc(row.position)}</td></tr>`).join("")
    : `<tr><td colspan="5" class="small">No clubs.</td></tr>`;

  const flagRows = data.flags.length
    ? data.flags.map((row) => `<tr class="${row.urgent ? "op-urgent" : ""}">
        <td>${esc(row.categories.join(" · "))}</td>
        <td>${row.urgent ? "urgent" : "open"}${row.held ? " · held" : ""}</td>
        <td>${esc(row.excerpt)}</td>
        <td>${esc(row.author)}<br><span class="small">${esc(row.unit)}</span></td>
        <td>${esc(when(row.when))}</td>
      </tr>`).join("")
    : `<tr><td colspan="5" class="small">No open flags.</td></tr>`;

  const teacherRows = data.teachers.length
    ? data.teachers.map((row) => `<tr>
        <td>${esc(row.name)}</td>
        <td>${row.operator ? "operator" : row.provenance === "steward" ? "steward" : "legacy"}</td>
        <td>${row.active ? "active" : "inactive"}</td>
        <td>${row.classes}</td>
        <td>${row.active && !row.operator ? `<form method="post" action="/operator" class="inline"><input type="hidden" name="action" value="deactivate"><input type="hidden" name="teacher" value="${esc(row.id)}"><button class="ghost" type="submit">Deactivate</button></form>` : ""}</td>
      </tr>`).join("")
    : `<tr><td colspan="5" class="small">No teacher accounts.</td></tr>`;

  const eventRows = data.events.length
    ? data.events.map((row) => `<li><span class="small">${esc(when(row.at))}</span> · <b>${esc(row.kind)}</b> · ${esc(row.who)}${row.unit ? " · " + esc(row.unit) : ""}</li>`).join("")
    : `<li class="small">No events.</li>`;

  return `<main class="shell">
    <header><p class="k">operator · ${esc("Tom")}</p><h1>Everything on the shelf.</h1>
    <p class="lede">Every class, every club, every flag, every seat request and every teacher account. This page is read-only except for the two acts shown; both are logged.</p><p><a class="pill" href="/console">Your steward console</a> <a class="pill" href="/clubs">Clubs</a></p></header>
    ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
    ${notice ? `<p class="club-notice">${esc(notice)}</p>` : ""}
    ${claimUrl ? `<p class="club-notice">Claim link (once): <a href="${esc(claimUrl)}">${esc(claimUrl)}</a></p>` : ""}

    <section class="op-grid">
      ${stat("pupils", data.stats.pupils)}${stat("stewards", data.stats.stewards)}${stat("classes", data.stats.classes)}${stat("clubs", data.stats.clubs)}
      ${stat("notes", data.stats.notes)}${stat("shared", data.stats.sharedNotes)}${stat("open flags", data.stats.flagsOpen)}${stat("urgent", data.stats.flagsUrgent)}
      ${stat("held notes", data.stats.heldNotes)}${stat("requests", data.stats.requests)}${stat("live sessions", data.stats.activeSessions)}${stat("read today", duration(data.stats.secondsToday))}
    </section>

    <section class="card"><h2 class="k">seat requests</h2>
      <table class="op-table"><thead><tr><th>who</th><th>why</th><th>asked</th><th></th></tr></thead><tbody>${requestRows}</tbody></table>
    </section>

    <section class="card"><h2 class="k">classes</h2>
      <table class="op-table"><thead><tr><th>class</th><th>steward</th><th>readers</th><th>clubs</th><th>flags</th></tr></thead><tbody>${classRows}</tbody></table>
    </section>

    <section class="card"><h2 class="k">clubs</h2>
      <table class="op-table"><thead><tr><th>club</th><th>class</th><th>steward</th><th>readers</th><th>board</th></tr></thead><tbody>${clubRows}</tbody></table>
    </section>

    <section class="card"><h2 class="k">flags</h2>
      <table class="op-table"><thead><tr><th>category</th><th>state</th><th>excerpt</th><th>reader</th><th>when</th></tr></thead><tbody>${flagRows}</tbody></table>
    </section>

    <section class="card"><h2 class="k">teachers and stewards</h2>
      <table class="op-table"><thead><tr><th>name</th><th>seat</th><th>state</th><th>classes</th><th></th></tr></thead><tbody>${teacherRows}</tbody></table>
    </section>

    ${peopleTable(data.people)}

    <section class="card"><h2 class="k">recent activity</h2><ul class="op-events">${eventRows}</ul></section>
  </main>`;
}
