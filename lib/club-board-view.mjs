// THE CLUB BOARD — a weekly snapshot in leagues of six. Three axes, no reading volume, no pupil names.
const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));
const band = (pct) => {
  const filled = Math.max(1, Math.min(5, Math.round(pct / 20)));
  return "█".repeat(filled) + "░".repeat(5 - filled);
};

const card = (club, position) => `
  <article class="club-score">
    <p class="k">${position}${position === 1 ? "st" : position === 2 ? "nd" : position === 3 ? "rd" : "th"} · ${club.readers} reader${club.readers === 1 ? "" : "s"}${club.eligible ? "" : " · not eligible for first"}</p>
    <h2><a href="/club?id=${esc(club.club_id)}">${esc(club.name)}</a></h2>
    <p class="small">cooperation <code>${band(Number(club.coop_pct))}</code></p>
    <p class="small">annotation <code>${band(Number(club.ann_pct))}</code></p>
    <p class="small">engagement <code>${band(Number(club.eng_pct))}</code></p>
    ${club.eligible ? "" : `<p class="small">Needs two axes above the league median to be eligible for first.</p>`}
  </article>`;

export function boardPage(board, { error = "", notice = "", isTeacher = false } = {}) {
  if (!board) {
    return `<main class="shell"><header><p class="k">circle board</p><h1>No snapshot yet.</h1>
      <p class="lede">The board is taken weekly. ${isTeacher ? "Take the first snapshot below." : "Your Club Lead will take the first snapshot."}</p></header>
      ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
      ${notice ? `<p class="club-notice">${esc(notice)}</p>` : ""}
      ${isTeacher ? `<form method="post" action="/clubs/board"><input type="hidden" name="action" value="compute"><button class="act" type="submit">Take a snapshot</button></form>` : ""}
      <p class="small"><a href="/clubs">All circles</a></p></main>`;
  }

  const leagues = board.leagues.map(({ league, clubs }) => `
    <section class="card">
      <h2 class="k">league ${league}</h2>
      <div class="club-grid">${clubs.map((club) => card(club, Number(club.position))).join("")}</div>
    </section>`).join("");

  return `<main class="shell">
    <header><p class="k">circle board · ${esc(new Date(board.takenAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }))}</p>
    <h1>The board.</h1>
    <p class="lede">Cooperation 45 · annotation 30 · engagement 25. Reading is tracked by the Club Lead and is not on this board. A club needs three readers to be ranked, and two axes above the league median to be eligible for first.</p></header>
    ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
    ${notice ? `<p class="club-notice">${esc(notice)}</p>` : ""}
    <section class="card">
      <h2 class="k">this season, together</h2>
      <p>${board.totals.commonReads} common reads · ${board.totals.answeredNotes} answered annotations · ${board.totals.engagedThreads} threads with a second reader · ${board.totals.textsOpened} texts opened by quorum.</p>
    </section>
    ${leagues}
    ${isTeacher ? `<form method="post" action="/clubs/board"><input type="hidden" name="action" value="compute"><button class="act" type="submit">Take a new snapshot</button></form>` : ""}
    <p class="small"><a href="/clubs">All circles</a></p>
  </main>`;
}
