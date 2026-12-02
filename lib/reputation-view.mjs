// Visible reader standing and the steward's weekly rating table.

const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const nameOf = (row) => row.penName || "a reader";
const num = (value) => (Math.round(Number(value) * 10) / 10).toFixed(1);

const bar = (rating) => {
  const width = Math.max(0, Math.min(100, Number(rating) * 10));
  return `<span class="standing-bar" aria-hidden="true"><span style="width:${width}%"></span></span>`;
};

const row = (person, index) => `      <tr>
        <td class="standing-pos">${index + 1}</td>
        <td><strong>${esc(nameOf(person))}</strong>${person.id === person.meId ? ' <span class="small">you</span>' : ""}</td>
        <td class="standing-score">${num(person.rating)}<span class="standing-den">/10</span></td>
        <td>${bar(person.rating)}</td>
        <td class="small">${person.helpful} helpful · ${person.upheld} upheld${person.failed ? ` · ${person.failed} failed` : ""}</td>
      </tr>`;

const myCard = (me, weekRow, lifeRow) => `  <section class="card standing-self">
    <p class="k">your standing</p>
    <div class="standing-headline"><strong class="standing-big">${num(weekRow.rating)}</strong><span class="standing-of">/10 this week</span></div>
    ${bar(weekRow.rating)}
    <p class="small">Lifetime ${num(lifeRow.rating)}/10 · ${weekRow.helpful} helpful votes received · ${weekRow.upheld} upheld downvotes cast</p>
    <p class="small">Built from notes other readers value, lifts, traces, replies, and downvotes a steward upholds. Reading itself is not scored.</p>
  </section>`;

export function profileStandingCard(weekRow, lifeRow) {
  return `  <section class="card standing-self">
    <p class="k">your standing</p>
    <div class="standing-headline"><strong class="standing-big">${num(weekRow.rating)}</strong><span class="standing-of">/10 this week</span></div>
    ${bar(weekRow.rating)}
    <p class="small">Lifetime ${num(lifeRow.rating)}/10 · <a href="/leaderboard">see the class leaderboard</a></p>
  </section>`;
}

export function standingView({ me, rows, weekRow, lifeRow }) {
  const withMe = rows.map((person) => ({ ...person, meId: me.id }));
  return `  <header class="top"><a href="/profile" style="color:inherit">jollimo.</a><span><a href="/profile">your reading</a> · <a href="/">the shelf</a></span></header>
  <section class="unit" style="grid-column:1/-1">
    <p class="kicker">the class leaderboard</p>
    <h1>Reading, recognised.</h1>
    <p class="lede">A rating out of ten for what other readers do with your reading. Not for pages turned, and not for attendance.</p>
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
  </section>`;
}

export function stewardReputationView({ rows, sections, chosen, average }) {
  const withMe = rows.map((person) => ({ ...person, meId: "" }));
  return `  <header class="top"><a href="/console" style="color:inherit">jollimo.</a><span><a href="/console">console</a> · <a href="/">the shelf</a></span></header>
  <section class="unit" style="grid-column:1/-1">
    <p class="kicker">steward summary · last seven days</p>
    <h1>Weekly standing</h1>
    <p class="lede">A rating out of ten for each reader in ${esc(chosen ? chosen.name : "your class")}. Class average <strong>${num(average)}/10</strong>.</p>
    <p><a class="pill" href="/review">Review Qwen's downvote proposals</a></p>
    <form method="get" action="/reputation" class="standing-pick">
      <label for="section">class</label>
      <select id="section" name="section">${sections.map((section) => `<option value="${esc(section.id)}"${section.id === chosen?.id ? " selected" : ""}>${esc(section.name)}</option>`).join("")}</select>
      <button class="pill" type="submit">Show</button>
    </form>
    <section class="card">
      <table class="standing-table">
        <thead><tr><th></th><th>reader</th><th>rating</th><th></th><th>evidence</th></tr></thead>
        <tbody>
${withMe.map(row).join("\n")}
        </tbody>
      </table>
    </section>
    <p class="small">A downvote counts after a steward upholds it in review. It lowers the note and rewards the judgment of the reader who called it; a failed review costs that reader. Reading itself is not scored.</p>
  </section>`;
}
