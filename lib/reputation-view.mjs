// Visible reader standing and the steward's weekly room.

const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const nameOf = (row) => row.penName || "a reader";
const num = (value) => (Math.round(Number(value) * 10) / 10).toFixed(1);
const initial = (name) => String(name || "?").trim().charAt(0).toUpperCase();
const pct = (rating) => Math.max(0, Math.min(100, Number(rating) * 10));

const bar = (rating) => `<span class="standing-bar" aria-hidden="true"><span style="width:${pct(rating)}%"></span></span>`;
const ring = (rating, small = false) => `<span class="rep-ring${small ? " rep-ring-small" : ""}" style="--pct:${pct(rating)}%"><strong>${num(rating)}</strong></span>`;

const row = (person, index) => `      <tr>
        <td class="standing-pos">${index + 1}</td>
        <td><strong>${esc(nameOf(person))}</strong>${person.id === person.meId ? ' <span class="small">you</span>' : ""}</td>
        <td class="standing-score">${num(person.rating)}<span class="standing-den">/10</span></td>
        <td>${bar(person.rating)}</td>
        <td class="small">R ${num(person.readingScore)} · A ${num(person.annotationScore)} · C ${num(person.connectionScore)}</td>
      </tr>`;

const myCard = (me, weekRow, lifeRow) => `  <section class="card standing-self">
    <p class="k">your standing</p>
    <div class="standing-headline"><strong class="standing-big">${num(weekRow.rating)}</strong><span class="standing-of">/10 this week</span></div>
    ${bar(weekRow.rating)}
    <p class="small">Reading ${num(weekRow.readingScore)} · Annotation ${num(weekRow.annotationScore)} · Connection ${num(weekRow.connectionScore)}</p>
    <p class="small">Lifetime ${num(lifeRow.rating)}/10 · ${weekRow.helpful} helpful votes received · ${weekRow.upheld} upheld downvotes cast</p>
    <p class="small">Reading 6.0 · annotation 2.5 · connection 1.5. Peer votes are recognition, not a grade.</p>
  </section>`;

export function profileStandingCard(weekRow, lifeRow) {
  return `  <section class="card standing-self">
    <p class="k">your standing</p>
    <div class="standing-headline"><strong class="standing-big">${num(weekRow.rating)}</strong><span class="standing-of">/10 this week</span></div>
    ${bar(weekRow.rating)}
    <p class="small">Reading ${num(weekRow.readingScore)} · Annotation ${num(weekRow.annotationScore)} · Connection ${num(weekRow.connectionScore)}</p>
    <p class="small">Lifetime ${num(lifeRow.rating)}/10 · <a href="/leaderboard">see the class leaderboard</a></p>
  </section>`;
}

function unitHref(unit) {
  const [book = "", chapter = "1"] = String(unit || "").split("::");
  return `/book/${encodeURIComponent(book)}/${encodeURIComponent(chapter || "1")}/`;
}

function claimHref(unit, id) {
  const [book = "", chapter = "1"] = String(unit || "").split("::");
  return `/claims?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter || "1")}&unit=${encodeURIComponent(unit || "")}&claim=${encodeURIComponent(id)}`;
}

function evidenceSection(evidence = {}) {
  const peerNotes = evidence.peerNotes || [];
  const claims = evidence.claims || [];
  return `  <section class="card standing-evidence" id="weekly-evidence">
    <p class="k">what counted this week</p>
    <h2>Peer notes and claims.</h2>
    <p class="small">Recognition, not a grade. Peer notes and claim awards are shown for the room, but do not change this week's reading.</p>
    <div class="standing-evidence-grid">
      <div>
        <h3>Peer notes <span>${peerNotes.length}</span></h3>
        ${peerNotes.length ? `<ul>${peerNotes.map((note) => `<li><a href="${unitHref(note.unit)}"><strong>${esc(note.penName)}</strong>${note.quote ? ` · “${esc(note.quote)}”` : ""}</a><small>${note.helpful} helpful vote${note.helpful === 1 ? "" : "s"} · ${esc(String(note.unit || "").split("::").slice(2).join(" · ") || "reading")}</small><p>${esc(String(note.body || "").slice(0, 180))}</p></li>`).join("")}</ul>` : `<p class="small">No peer notes have received a helpful vote this week yet.</p>`}
      </div>
      <div>
        <h3>Claims <span>${claims.length}</span></h3>
        ${claims.length ? `<ul>${claims.map((claim) => `<li><a href="${claimHref(claim.unit, claim.id)}"><strong>${esc(claim.penName)}</strong> · +${claim.points} points</a><small>${esc(claim.role)} · ${esc(String(claim.unit || "").split("::").slice(2).join(" · ") || "reading")}</small><p>${esc(String(claim.body || "").slice(0, 180))}</p></li>`).join("")}</ul>` : `<p class="small">No claim awards have counted this week yet.</p>`}
      </div>
    </div>
  </section>`;
}

export function standingView({ me, rows, weekRow, lifeRow, evidence = {} }) {
  const withMe = rows.map((person) => ({ ...person, meId: me.id }));
  return `  <header class="top" style="grid-column:1/-1; justify-content:flex-end"><span><a href="/profile">your reading</a> &nbsp;·&nbsp; <a href="/shelf">the shelf</a></span></header>
  <section class="unit" style="grid-column:1/-1">
    <p class="kicker">the class leaderboard</p>
    <h1>Reading, recognised.</h1>
    <p class="lede">This week's reading, out of ten: reading 6.0, annotation 2.5, connection 1.5. Public under pen names.</p>
    ${myCard(me, weekRow, lifeRow)}
    <section class="card">
      <p class="k">this week · rating out of 10</p>
      <table class="standing-table">
        <thead><tr><th></th><th>reader</th><th>rating</th><th></th><th></th></tr></thead>
        <tbody>
${withMe.map(row).join("\n")}
        </tbody>
      </table>
    </section>
    ${evidenceSection(evidence)}
  </section>`;
}

function podiumCard(person, place) {
  const label = place === 1 ? "first" : place === 2 ? "second" : "third";
  const lifetime = person.lifetime ? num(person.lifetime.rating) : "—";
  return `<article class="rep-podium-card rep-place-${place}" aria-label="${esc(nameOf(person))}, ${label} place, ${num(person.rating)} out of 10">
    <span class="rep-podium-rank">0${place}</span>
    ${place === 1 ? '<span class="rep-crown" aria-hidden="true">✦</span>' : ""}
    <div class="rep-avatar">${esc(initial(nameOf(person)))}</div>
    <p class="rep-podium-name">${esc(nameOf(person))}</p>
    ${ring(person.rating)}
    <p class="rep-podium-ten">out of ten</p>
    <p class="rep-podium-evidence">${person.helpful} helpful · ${person.upheld} upheld</p>
    <p class="rep-podium-lifetime">lifetime ${lifetime}</p>
  </article>`;
}

function boardRow(person, index) {
  const lifetime = person.lifetime ? num(person.lifetime.rating) : "—";
  return `<li class="rep-board-row">
    <span class="rep-board-pos">${String(index).padStart(2, "0")}</span>
    <span class="rep-board-mono" aria-hidden="true">${esc(initial(nameOf(person)))}</span>
    <span class="rep-board-person"><a href="/reader?id=${encodeURIComponent(person.id)}">${esc(nameOf(person))}</a><span class="rep-board-life">lifetime ${lifetime}</span></span>
    <span class="rep-board-rating">${num(person.rating)}<small>/10</small></span>
    <span class="rep-board-bar" aria-hidden="true"><span style="width:${pct(person.rating)}%"></span></span>
    <span class="rep-board-evidence">${person.helpful} helpful${person.upheld ? ` · ${person.upheld} upheld` : ""}${person.failed ? ` · ${person.failed} failed` : ""}</span>
  </li>`;
}

export function stewardReputationView({ rows, sections, chosen, average }) {
  const ranked = rows.slice();
  const lifetimeOrder = [...ranked].sort((a, b) => (b.lifetime?.rating || 0) - (a.lifetime?.rating || 0) || b.rating - a.rating);
  const lifetimeRank = new Map(lifetimeOrder.map((person, index) => [person.id, index + 1]));
  const podium = ranked.slice(0, 3);
  const rest = ranked.slice(3);
  const totalHelpful = ranked.reduce((sum, person) => sum + (person.helpful || 0), 0);
  const totalUpheld = ranked.reduce((sum, person) => sum + (person.upheld || 0), 0);
  const sectionName = chosen ? chosen.name : "your class";
  const picker = `<form method="get" action="/reputation" class="rep-picker"><label for="section">room</label><select id="section" name="section">${sections.map((section) => `<option value="${esc(section.id)}"${section.id === chosen?.id ? " selected" : ""}>${esc(section.name)}</option>`).join("")}</select><button type="submit">switch</button></form>`;

  return `  <header class="rep-nav" style="grid-column:1/-1">
    <span><a href="/console">← console</a></span>
    <span><a href="/review">review desk</a> &nbsp;·&nbsp; <a href="/shelf">shelf</a></span>
  </header>
  <main class="rep-shell">
    <section class="rep-hero">
      <div class="rep-hero-copy">
        <p class="rep-kicker">the weekly room <span>·</span> ${esc(sectionName)}</p>
        <h1>This week<br>in the room.</h1>
        <p class="rep-lede">How each reader’s notes landed with the class this week: helpful votes, lifts, traces, replies and upheld objections. Not pages read. Not attendance.</p>
        <div class="rep-hero-tools">${picker}<a class="rep-review-link" href="/review">Review proposals <span>↗</span></a></div>
      </div>
      <aside class="rep-pulse">
        <div class="rep-pulse-top"><span class="rep-pulse-label">class pulse</span><span class="rep-pulse-live"><i></i> this week</span></div>
        <div class="rep-pulse-ring" style="--pct:${pct(average)}%"><strong>${num(average)}</strong><span>/10</span></div>
        <p class="rep-pulse-line">${ranked.length} reader${ranked.length === 1 ? "" : "s"} in the room</p>
        <div class="rep-pulse-stats"><span><b>${totalHelpful}</b> helpful</span><span><b>${totalUpheld}</b> upheld</span></div>
      </aside>
    </section>

    ${podium.length ? `<section class="rep-podium-section">
      <div class="rep-section-head"><p class="rep-kicker">top three this week</p><span>${esc(chosen ? chosen.name : "this week")}</span></div>
      <div class="rep-podium rep-count-${podium.length}">
        ${podium[1] ? podiumCard(podium[1], 2) : ""}
        ${podiumCard(podium[0], 1)}
        ${podium[2] ? podiumCard(podium[2], 3) : ""}
      </div>
    </section>` : `<section class="rep-empty"><p class="rep-kicker">quiet room</p><h2>No readers yet.</h2><p>When this room starts reading, the first names will land here.</p></section>`}

    ${rest.length ? `<section class="rep-board">
      <div class="rep-section-head"><p class="rep-kicker">everyone else this week</p><span>${rest.length} more</span></div>
      <ol class="rep-board-list">
        ${rest.map((person, index) => boardRow(person, index + 4)).join("")}
      </ol>
    </section>` : ""}

    <section class="rep-note">
      <p class="rep-kicker">how the rating works</p>
      <p>Reading 6.0 · annotation 2.5 · connection 1.5. Reading is minutes and completed works; annotation is first notes and further notes; connection is reader-made intertext links. Peer votes are recognition, not a grade.</p>
      <p class="rep-note-sig">${ranked.length} readers · ${totalHelpful} helpful signals · ${totalUpheld} upheld objections</p>
    </section>
  </main>`;
}
