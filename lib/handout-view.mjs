// HANDOUTS — steward's custom reading page and the reader's handout surface.

import { pasteCueHtml } from "./paste-origin.mjs";
const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));
const when = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
const words = (n) => (n ? `${n} word${n === 1 ? "" : "s"}` : "");

export function handoutsPage({ section, handouts, clubs, error = "", notice = "" }) {
  const clubOptions = clubs.length
    ? `<option value="">group only — whole group</option>${clubs.map((club) => `<option value="${esc(club.id)}">offer to ${esc(club.name)}</option>`).join("")}`
    : `<option value="">group only — whole group</option>`;

  const rows = handouts.length
    ? handouts.map((handout) => {
        const club = clubs.find((row) => row.id === handout.club_id);
        const state = !handout.club_id ? "whole group" : handout.accepted_at ? `accepted by ${club?.name || "club"}` : `offered to ${club?.name || "club"} — waiting for host`;
        return `<tr>
          <td class="rd-name"><a href="/handout?id=${esc(handout.id)}">${esc(handout.title)}</a><span class="rd-sub">${esc(handout.source || "no source given")} · ${words(handout.words)}</span></td>
          <td>${esc(state)}</td>
          <td>${esc(when(handout.created_at))}</td>
          <td><form method="post" action="/handout-delete" class="op-inline"><input type="hidden" name="id" value="${esc(handout.id)}"><button class="op-btn" type="submit">Archive</button></form></td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="4" class="rd-empty">No handouts yet.</td></tr>`;

  return `<main class="shell">
    <header class="head"><p class="k">custom reading · ${esc(section?.name || "your group")}</p><h1>Bring a text in.</h1>
    <p class="lede">A handout is yours to give: one group, one text, private. Offer it to a club and the host decides whether it enters the club's shelf.</p></header>
    ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
    ${notice ? `<p class="club-notice">${esc(notice)}</p>` : ""}

    <section class="card">
      <h2 class="k">make a handout</h2>
      <form method="post" action="/handouts" class="club-form">
        <label class="door-field"><span>Title</span><input name="title" maxlength="120" required placeholder="The opening of The Waves"></label>
        <label class="door-field"><span>Source (optional)</span><input name="source" maxlength="200" placeholder="Virginia Woolf, 1931"></label>
        <label class="door-field"><span>Text</span><textarea name="body" rows="10" maxlength="40000" required placeholder="Paste the passage. Blank lines separate paragraphs."></textarea></label>
        <label class="door-field"><span>Give it to</span><select name="club">${clubOptions}</select></label>
        <label class="rd-check"><input type="checkbox" name="permission" value="yes" required> This is public domain, my own work, or I have permission to share it with this group.</label>
        <button class="act club-submit" type="submit">Make handout</button>
      </form>
    </section>

    <section class="card">
      <h2 class="k">handouts in this group</h2>
      <table class="rd-table"><thead><tr><th>reading</th><th>where</th><th>made</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <p class="rd-note">A handout is never on the public shelf and never in the register. Archive removes it from readers; it does not delete their notes.</p>
    </section>

    <p class="small"><a class="pill" href="/console?section=${esc(section?.id || "")}">← console</a></p>
  </main>`;
}

export function handoutPage({ handout, section, club, paragraphs, notes, isSteward, accepted, error = "", notice = "" }) {
  const notesFor = (index) => notes.filter((note) => note.paragraph === index);
  const rendered = paragraphs.map((paragraph, index) => {
    const own = notesFor(index);
    return `<section class="handout-paragraph" id="p${index}">
      <p class="handout-text">${esc(paragraph)}</p>
      ${own.length ? `<div class="handout-notes">${own.map((note) => `<article class="handout-note">
        <p class="rd-body">${esc(note.body)}</p>
        ${pasteCueHtml(note.pasteCue)}
        <p class="rd-meta"><span class="rd-badge">${esc(note.tag)}</span> ${note.shared ? `<span class="rd-badge ok">shared</span>` : `<span class="rd-badge">private</span>`} <span>${note.own ? "you" : esc(note.author || "a reader")} · ${esc(when(note.created_at))}</span></p>
      </article>`).join("")}</div>` : ""}
      <details class="handout-write"><summary>Note this paragraph</summary>
        <form method="post" action="/handout-note" class="handout-form" data-paste-origin>
          <input type="hidden" name="id" value="${esc(handout.id)}">
          <input type="hidden" name="paragraph" value="${index}">
          <input type="hidden" name="quote" value="${esc(paragraph.slice(0, 200))}">
          <label class="door-field"><span>What do you notice?</span><textarea name="body" rows="3" maxlength="400" required></textarea></label>
          <label class="rd-check"><input type="checkbox" name="shared" value="yes"> Share this note with the group</label>
          <button class="act club-submit" type="submit">Leave note</button>
        </form>
      </details>
    </section>`;
  }).join("");

  return `<main class="shell">
    <header class="head"><p class="k">handout · ${esc(section?.name || "group")}${club ? ` · ${esc(club.name)}` : ""}</p>
      <h1>${esc(handout.title)}</h1>
      ${handout.source ? `<p class="lede">${esc(handout.source)}</p>` : ""}
      <p class="small">${words(handout.words)} · private to this ${club ? "club" : "group"}${isSteward ? ` · <a href="/handouts">manage handouts</a>` : ""}</p>
      ${club && !accepted ? `<p class="club-notice">This reading has been offered to the club; the host decides whether it enters the shelf.</p>` : ""}
    </header>
    ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
    ${notice ? `<p class="club-notice">${esc(notice)}</p>` : ""}
    <article class="card handout-body">${rendered}</article>
    <p class="small">${isSteward ? `<a class="pill" href="/handouts">← handouts</a> <a class="pill" href="/console">console</a>` : `<a class="pill" href="/profile">← your reading</a>`} <a href="/">the shelf</a></p>
  </main>`;
}
