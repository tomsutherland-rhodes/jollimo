// A CLASS-SAFE READER OVERVIEW.
// What classmates can see: pen name, weekly standing, and notes already shared
// to the class field. Never private notes, reading time, messages, or codes.

const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const num = (value) => (Math.round(Number(value) * 10) / 10).toFixed(1);
const when = (iso) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

const noteWhere = (unit) => {
  const parts = String(unit || "").split("::");
  return parts[2] || parts[1] || parts[0] || "a book";
};

export function publicReaderView({ person, section, standing, notes = [] }) {
  const rating = standing?.rating || 0;
  const lifetime = standing?.lifetime?.rating || 0;
  const shared = notes.slice(0, 8);
  return `  <header class="top" style="grid-column:1/-1; justify-content:flex-end"><span><a href="/leaderboard">leaderboard</a> &nbsp;·&nbsp; <a href="/">the shelf</a></span></header>
  <main class="reader-public">
    <p class="kicker">reader ${section ? "in " + esc(section) : ""}</p>
    <h1>${esc(person.pen_name || "A reader")}</h1>
    <p class="reader-public-lede">A pen name from this week’s room. Only notes already shared with the class appear here.</p>
    <div class="reader-public-grid">
      <section class="reader-public-score">
        <p class="k">this week</p>
        <span class="rep-ring" style="--pct:${Math.max(0, Math.min(100, Number(rating) * 10))}%"><strong>${num(rating)}</strong></span>
        <p class="reader-public-ten">out of ten</p>
        <p class="small">Reading ${num(standing?.readingScore)} · Annotation ${num(standing?.annotationScore)} · Connection ${num(standing?.connectionScore)}</p>
        <p class="small">Lifetime ${num(lifetime)}/10 · ${standing?.helpful || 0} helpful · ${standing?.upheld || 0} upheld</p>
      </section>
      <section class="reader-public-notes">
        <p class="k">shared with the class</p>
        ${shared.length ? shared.map((note) => `<article class="reader-public-note">
          ${note.quote ? `<p class="q">“${esc(note.quote)}”</p>` : ""}
          <p>${esc(note.body || "")}</p>
          <p class="small">${esc(noteWhere(note.unit))} · ${esc(note.tag || "observation")} · ${esc(when(note.created_at || note.created))}</p>
        </article>`).join("") : '<p class="small">No shared notes yet.</p>'}
      </section>
    </div>
  </main>`;
}
