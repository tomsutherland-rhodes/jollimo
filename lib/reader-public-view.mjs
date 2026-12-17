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

export function publicReaderView({ person, section, standing, notes = [], books = [], stats = {} }) {
  const rating = standing?.rating || 0;
  const lifetime = standing?.lifetime?.rating || 0;
  const shared = notes.slice(0, 8);
  const stat = (label, value) => `<div class="reader-public-stat"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;
  return `  <header class="top" style="grid-column:1/-1; justify-content:flex-end"><span><a href="/leaderboard">leaderboard</a> &nbsp;·&nbsp; <a href="/">the shelf</a></span></header>
  <main class="reader-public">
    <p class="kicker">reader ${section ? "in " + esc(section) : ""}</p>
    <h1>${esc(person.pen_name || "A reader")}</h1>
    <p class="reader-public-lede">A pen name from this week’s Club. Only shared annotations appear here; private notes, reading time and messages stay private.</p>
    <div class="reader-public-grid">
      <section class="reader-public-score">
        <p class="k">this week</p>
        <span class="rep-ring" style="--pct:${Math.max(0, Math.min(100, Number(rating) * 10))}%"><strong>${num(rating)}</strong></span>
        <p class="reader-public-ten">out of ten</p>
        <p class="small">Reading ${num(standing?.readingScore)} · Annotation ${num(standing?.annotationScore)} · Connection ${num(standing?.connectionScore)}</p>
        <p class="small">Lifetime ${num(lifetime)}/10 · ${standing?.helpful || 0} helpful · ${standing?.upheld || 0} upheld</p>
        <div class="reader-public-stats">
          ${stat("texts opened", stats.booksOpened ?? 0)}
          ${stat("parts", stats.chaptersStarted ?? 0)}
          ${stat("shared annotations", stats.sharedNotes ?? 0)}
          ${stat("helpful votes", stats.helpful ?? 0)}
        </div>
      </section>
      <section class="reader-public-notes">
        <p class="k">reading</p>
        ${books.length ? `<ul class="reader-public-books">${books.map((book) => `<li><a href="/book/${encodeURIComponent(book.slug)}/">${esc(book.title)}</a><span>${esc(book.author || "")} · ${book.chapters} part${book.chapters === 1 ? "" : "s"}</span></li>`).join("")}</ul>` : '<p class="small">No texts opened yet.</p>'}
        <p class="k">top annotations</p>
        ${shared.length ? shared.map((note) => `<article class="reader-public-note">
          ${note.quote ? `<p class="q">“${esc(note.quote)}”</p>` : ""}
          <p>${esc(note.body || "")}</p>
          <p class="small">${esc(noteWhere(note.unit))} · ${esc(note.tag || "observation")}${note.subtype ? ` · ${esc(note.subtype)}` : ""} · ${note.helpful || 0} helpful · ${esc(when(note.created_at || note.created))}</p>
        </article>`).join("") : '<p class="small">No shared annotations yet.</p>'}
      </section>
    </div>
  </main>`;
}
