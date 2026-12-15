// CLUB PAGES — the door's own form language, not a broken inline form.
const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));
const weekText = (season) => `week ${season.week} of 4 · ends ${season.ends.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;

export function clubsPage({ clubs, sections, canCreate = false, error = "", notice = "" }) {
  const cards = clubs.length
    ? clubs.map((club) => `
      <article class="club-card">
        <p class="k">${club.joined ? "your circle" : "open circle"} · ${club.members} reader${club.members === 1 ? "" : "s"}</p>
        <h2><a href="/club?id=${esc(club.id)}">${esc(club.name)}</a></h2>
        ${club.charter ? `<p class="club-charter">${esc(club.charter)}</p>` : ""}
        <p class="small">${weekText(club.season)}</p>
        <div class="club-actions">
          <a class="pill" href="/club?id=${esc(club.id)}">Open</a>
          ${club.joined ? "" : `<form method="post" action="/club"><input type="hidden" name="action" value="join"><input type="hidden" name="club" value="${esc(club.id)}"><button class="act small" type="submit">Join</button></form>`}
        </div>
      </article>`).join("")
    : `<p class="club-empty">No circles yet. Make the first one — a name, a sentence about what it is for, and it exists.</p>`;

  const sectionField = sections.length > 1
    ? `<label class="door-field"><span>Club</span><select name="section">${sections.map((section) => `<option value="${esc(section.id)}">${esc(section.name)}</option>`).join("")}</select></label>`
    : `<input type="hidden" name="section" value="${esc(sections[0]?.id || "")}">`;

  return `<main class="shell">
    <header class="head"><p class="k">circles</p><h1>Read together, by choice.</h1>
    <p class="lede">A circle is a set of readers who chose each other. It has a name, a sentence about what it is for, a shelf it opens by quorum, and a season of four weeks. Anyone in the group may join or leave; the Club Lead can see every circle but does not sit in it.</p></header>
    ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
    ${notice ? `<p class="club-notice">${esc(notice)}</p>` : ""}

    ${canCreate ? `<section class="card club-make">
      <h2 class="k">make a circle</h2>
      <form method="post" action="/clubs" class="club-form">
        ${sectionField}
        <label class="door-field"><span>Name</span>
          <input name="name" maxlength="40" required placeholder="The Tuesday Readers">
        </label>
        <label class="door-field"><span>What is it for?</span>
          <textarea name="charter" rows="3" maxlength="400" placeholder="One sentence: what we read, and how we talk about it."></textarea>
        </label>
        <button class="act club-submit" type="submit">Create circle</button>
      </form>
    </section>` : `<section class="card"><h2 class="k">circles are made by readers</h2><p class="club-empty">A circle is a set of readers who chose each other. Readers make and host them; you can see every club, but you do not sit in it.</p></section>`}

    <section class="card">
      <h2 class="k">circles in your Club</h2>
      <div class="club-grid">${cards}</div>
    </section>

    <p class="small"><a class="pill" href="/club-board">Circle board</a> <a href="/">Back to the shelf</a></p>
  </main>`;
}

export function clubPage(view, { error = "", notice = "" } = {}) {
  const { club, season, members, joined, isHost, isTeacher, readers, quorum, texts, common, available } = view;
  const canOpen = isHost || readers >= quorum;
  const memberList = members.length
    ? members.map((member) => `<li>${esc(member.name)}${member.role === "host" ? " · host" : ""}${member.isTeacher ? " · Club Lead" : ""}</li>`).join("")
    : `<li>No readers yet.</li>`;
  const shelf = texts.length
    ? texts.map((text) => `<li><a href="/${esc(text.slug)}/">${esc(text.title)}</a> <span class="small">${esc(text.author)}</span></li>`).join("")
    : `<li class="small">The shelf is empty. Open a text below.</li>`;
  const commonList = common.length
    ? common.map((read) => `<article class="common-read">
        <p class="k">common read · ${read.readers} readers</p>
        ${read.quote ? `<p class="q">“${esc(read.quote)}”</p>` : ""}
        <p class="b">${esc(read.body)}</p>
        <p class="small">${esc(read.author)}${read.reasons.length ? " · " + read.reasons.map((reason) => esc(reason)).join(" · ") : ""}</p>
        <p><a class="pill" href="${esc(read.href)}">Open the line</a></p>
      </article>`).join("")
    : `<p class="small">No common reads yet. Two members lifting the same thread makes one.</p>`;

  const openForm = joined && canOpen
    ? `<form method="post" action="/club" class="club-form">
        <input type="hidden" name="action" value="open"><input type="hidden" name="club" value="${esc(club.id)}">
        <label class="door-field"><span>Open a text</span><select name="book">${available.map((book) => `<option value="${esc(book.slug)}">${esc(book.title)} — ${esc(book.author)}</option>`).join("")}</select></label>
        <button class="act club-submit" type="submit">Open it for the circle</button>
      </form>`
    : `<p class="small">${joined ? `The circle needs ${quorum} readers before it can open a text${readers ? ` — it has ${readers}` : ""}.` : "Join the circle to open a text with it."}</p>`;

  const joinLeave = isTeacher
    ? `<p class="small">You are the Club Lead for this circle. You can see it, but you do not count toward quorum.</p>`
    : joined
      ? `<form method="post" action="/club" class="inline"><input type="hidden" name="action" value="leave"><input type="hidden" name="club" value="${esc(club.id)}"><button class="ghost" type="submit">Leave circle</button></form>`
      : `<form method="post" action="/club" class="inline"><input type="hidden" name="action" value="join"><input type="hidden" name="club" value="${esc(club.id)}"><button class="act" type="submit">Join circle</button></form>`;

  return `<main class="shell">
    <header class="head"><p class="k">circle · ${joined ? "yours" : "open"}</p><h1>${esc(club.name)}</h1>
    ${club.charter ? `<p class="lede">${esc(club.charter)}</p>` : ""}
    <p class="small">${weekText(season)} · ${readers} reader${readers === 1 ? "" : "s"}${isHost ? " · you are host" : ""}</p>
    ${joinLeave}</header>
    ${isTeacher ? `<details class="card"><summary>Archive this Circle</summary>
      <form method="post" action="/club" class="club-form">
        <input type="hidden" name="action" value="archive"><input type="hidden" name="club" value="${esc(club.id)}">
        <label class="door-field"><span>Type the Circle name to confirm</span><input name="confirm" maxlength="40" required autocomplete="off" placeholder="${esc(club.name)}"></label>
        <p class="small">This hides the Circle from readers. Reader accounts, reading and annotations are kept.</p>
        <button class="act danger" type="submit">Archive Circle</button>
      </form>
    </details>` : ""}
    ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
    ${notice ? `<p class="club-notice">${esc(notice)}</p>` : ""}
    <section class="card"><h2 class="k">readers</h2><ul class="club-members">${memberList}</ul></section>
    <section class="card"><h2 class="k">the shelf</h2><ul class="club-shelf">${shelf}</ul>${openForm}</section>
    ${view.handouts?.length ? `<section class="card"><h2 class="k">readings from the Club Lead</h2><ul class="club-shelf">${view.handouts.map((handout) => `<li><a href="/handout?id=${esc(handout.id)}">${esc(handout.title)}</a> <span class="small">${esc(handout.source || "")} · ${handout.accepted_at ? "in the circle shelf" : isHost ? "offered — waiting for you" : "offered to the circle"}</span>${!handout.accepted_at && isHost ? ` <form method="post" action="/handout-accept" class="inline"><input type="hidden" name="id" value="${esc(handout.id)}"><input type="hidden" name="club" value="${esc(club.id)}"><button class="act small" type="submit">Accept</button></form>` : ""}</li>`).join("")}</ul></section>` : ""}
    <section class="card"><h2 class="k">common reads</h2>${commonList}</section>
    <p class="small"><a class="pill" href="/clubs">All circles</a> <a href="/">Back to the shelf</a></p>
  </main>`;
}
