import { HOME_DESK_CSS } from "./home-desk.mjs";

// The signed-in reader's home: achievement first, then the next move.
const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[char]));
const num = (value) => (Math.round(Number(value || 0) * 10) / 10).toFixed(1);
const dateLabel = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};

function progressBar(value) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(value || 0) * 100)));
  return `<div class="home-progress" aria-label="${pct}% complete"><span style="width:${pct}%"></span></div>`;
}

function scoreCard(week, life) {
  const rating = Number(week?.rating || 0);
  const lifeRating = Number(life?.rating || week?.lifetime?.rating || 0);
  return `<section class="home-card home-standing">
    <p class="k">this week</p>
    <div class="home-score"><strong>${num(rating)}</strong><span>/10</span></div>
    <p class="small">Reading ${num(week?.readingScore)} · Annotation ${num(week?.annotationScore)} · Connection ${num(week?.connectionScore)}</p>
    <p class="small">Reading Boost · ${week?.gameComplete ? "complete" : `<a href="/games/">Play a prompt book</a>`}</p>
    <p class="small">Lifetime ${num(lifeRating)}/10</p>
  </section>`;
}

function riskCard({ hasHistory, idleDays, weekMinutes, weekNotes }) {
  let title = "Start where you are.";
  let detail = "Read a few paragraphs and leave one note. That is enough for today.";
  let kind = "start";
  if (hasHistory) {
    if (idleDays >= 7 || (weekMinutes < 20 && idleDays >= 3)) {
      title = "Momentum is at risk.";
      detail = "You have been away for a few days. Fifteen minutes today is the smallest useful restart.";
      kind = "risk";
    } else if (idleDays >= 3 || weekMinutes < 30) {
      title = "Keep the week safe.";
      detail = `${weekMinutes ? `${weekMinutes} minutes read` : "No reading logged"} this week${weekNotes ? ` and ${weekNotes} note${weekNotes === 1 ? "" : "s"}` : ""}. A short reading block keeps you moving.`;
      kind = "watch";
    } else {
      title = "You are on track.";
      detail = `${weekMinutes} minutes and ${weekNotes} note${weekNotes === 1 ? "" : "s"} this week. Keep the rhythm.`;
      kind = "safe";
    }
  }
  return `<section class="home-card home-risk is-${kind}">
    <p class="k">your week</p>
    <h2>${title}</h2>
    <p>${detail}</p>
  </section>`;
}

function coverPaletteFor(slug) {
  let seed = 0;
  for (const char of String(slug || "")) seed = (seed + char.charCodeAt(0)) % 997;
  return COVER_PALETTE[seed % COVER_PALETTE.length];
}

function coverVars(slug) {
  const [coverA, coverB, coverInk, coverAccent] = coverPaletteFor(slug);
  return `--cover-a:${coverA};--cover-b:${coverB};--cover-ink:${coverInk};--cover-accent:${coverAccent}`;
}

function coverArt(slug, genre) {
  const key = String(slug || "").toLowerCase();
  const accent = 'var(--cover-accent)';
  const ink = 'var(--cover-ink)';
  const wrap = (art) => `<span class="cover-art" aria-hidden="true"><svg viewBox="0 0 160 240" preserveAspectRatio="xMidYMid slice">${art}</svg></span>`;
  if (key === "frankenstein") return wrap(`<path d="M100 0 L63 80 L84 80 L38 182 L86 115 L65 115 L108 19 L132 0 Z" fill="${accent}" opacity=".25"/><circle cx="118" cy="72" r="40" fill="none" stroke="${accent}" stroke-opacity=".36"/><circle cx="118" cy="72" r="29" fill="none" stroke="${accent}" stroke-opacity=".20"/><path d="M0 181 Q40 158 80 180 T160 172 V240 H0 Z" fill="${ink}" opacity=".08"/><path d="M22 212 h26 M66 218 h48 M128 198 h16" stroke="${accent}" stroke-opacity=".28"/>`);
  if (key === "midsummer") return wrap(`<circle cx="117" cy="65" r="39" fill="${accent}" opacity=".22"/><circle cx="133" cy="53" r="38" fill="var(--cover-b)" opacity=".94"/><circle cx="37" cy="77" r="1.8" fill="${accent}" opacity=".7"/><circle cx="51" cy="104" r="1.2" fill="${accent}" opacity=".55"/><circle cx="28" cy="126" r="1.4" fill="${accent}" opacity=".5"/><path d="M0 204 Q28 137 55 204 T110 204 T165 204 V240 H0 Z" fill="${ink}" opacity=".09"/><path d="M32 190 q8 -22 18 0 M98 200 q5 -16 11 0" fill="none" stroke="${accent}" stroke-opacity=".45"/>`);
  if (key === "dorian-gray") return wrap(`<ellipse cx="80" cy="88" rx="34" ry="48" fill="none" stroke="${accent}" stroke-opacity=".36"/><ellipse cx="80" cy="88" rx="25" ry="38" fill="none" stroke="${accent}" stroke-opacity=".20"/><circle cx="80" cy="88" r="2.8" fill="${accent}" opacity=".5"/><path d="M0 201 Q45 172 82 199 T160 190 V240 H0 Z" fill="${ink}" opacity=".08"/><path d="M22 224 h42 M112 226 h24" stroke="${accent}" stroke-opacity=".30"/>`);
  if (key === "hamlet") return wrap(`<path d="M80 35 L88 59 L113 59 L93 74 L101 99 L80 84 L59 99 L67 74 L47 59 L72 59 Z" fill="none" stroke="${accent}" stroke-opacity=".38"/><path d="M33 210 V130 Q33 101 61 101 M127 210 V130 Q127 101 99 101" fill="none" stroke="${accent}" stroke-opacity=".22"/><path d="M0 207 Q40 181 80 204 T160 196 V240 H0 Z" fill="${ink}" opacity=".08"/>`);
  if (key === "ozymandias") return wrap(`<circle cx="111" cy="77" r="35" fill="${accent}" opacity=".20"/><path d="M17 204 V133 h13 V204 M51 204 V151 h12 V204 M103 204 V119 h15 V204 M125 204 V161 h22 V204" fill="${accent}" opacity=".17"/><path d="M0 204 Q40 186 80 200 T160 194 V240 H0 Z" fill="${ink}" opacity=".09"/><path d="M26 108 Q60 91 94 108" fill="none" stroke="${accent}" stroke-opacity=".22"/>`);
  if (/play|drama/.test(String(genre || "").toLowerCase())) return wrap(`<path d="M0 0 H28 Q48 70 26 150 H0 Z" fill="${accent}" opacity=".14"/><path d="M160 0 H132 Q112 70 134 150 H160 Z" fill="${accent}" opacity=".14"/><path d="M28 0 H132 V18 H28 Z" fill="${accent}" opacity=".18"/><circle cx="80" cy="73" r="19" fill="none" stroke="${accent}" stroke-opacity=".30"/><path d="M54 190 Q80 164 106 190" fill="none" stroke="${accent}" stroke-opacity=".24"/>`);
  if (/poetry/.test(String(genre || "").toLowerCase())) return wrap(`<path d="M116 35 a38 38 0 1 0 26 66 a33 33 0 1 1 -26 -66 Z" fill="${accent}" opacity=".24"/><circle cx="42" cy="64" r="1.8" fill="${accent}" opacity=".7"/><circle cx="55" cy="108" r="1.2" fill="${accent}" opacity=".55"/><path d="M28 204 Q43 166 59 204 T91 204 T123 201 V240 H0 Z" fill="${ink}" opacity=".08"/><path d="M80 238 Q78 182 98 160" fill="none" stroke="${accent}" stroke-opacity=".28"/>`);
  return wrap(`<path d="M0 170 Q40 143 80 169 T160 162" fill="none" stroke="${accent}" stroke-opacity=".28"/><path d="M0 190 Q40 164 80 190 T160 182" fill="none" stroke="${accent}" stroke-opacity=".20"/><path d="M0 210 Q40 186 80 208 T160 202 V240 H0 Z" fill="${ink}" opacity=".08"/><circle cx="117" cy="64" r="24" fill="${accent}" opacity=".16"/>`);
}

function currentCard(book, picks = [], { heroCover = false } = {}) {
  if (!book) {
    const pickHtml = picks.length
      ? `<div class="home-picks">${picks.slice(0, 3).map((pick) => {
          return `<a class="home-pick" href="/book/${esc(pick.slug)}/1/" style="${coverVars(pick.slug)}">${coverArt(pick.slug, pick.genre)}<span>${esc(pick.genre || "reading")}</span><strong>${esc(pick.title)}</strong><em>${esc(pick.author || "")}</em></a>`;
        }).join("")}</div>`
      : "";
    return `<section class="home-card home-current home-empty">
      <div class="home-empty-copy">
        <p class="k">currently reading</p>
        <h2>No book open yet.</h2>
        <p>Choose one text and read a few blocks. Your next visit starts here.</p>
        <a class="act" href="/shelf">Find a book</a>
        ${picks.length ? `<p class="home-picks-label">Three doors in</p>${pickHtml}` : ""}
      </div>
    </section>`;
  }
  const pct = Math.round(Number(book.progress || 0) * 100);
  const minutes = Number(book.minutes || 0);
  const unitNoun = book.genre === "poetry" ? "poem" : book.genre === "play" ? "scene" : "chapter";
  const slug = String(book.book || book.continueAt || "").replace(/^\/book\//, "").split("/")[0];
  const cover = heroCover ? "" : `<a class="home-book" href="${esc(book.continueAt)}" aria-label="Continue ${esc(book.title)}" style="${coverVars(slug)}">
      ${coverArt(slug, book.genre)}
      <span class="home-book-kicker">${esc(book.genre || "reading")}</span>
      <strong>${esc(book.title)}</strong>
      <em>${esc(book.author || "")}</em>
      <span class="home-book-mark" aria-hidden="true">J</span>
    </a>`;
  return `<section class="home-card home-current home-reading${heroCover ? " has-hero-cover" : ""}">
    ${cover}
    <div class="home-current-copy">
      <p class="k">currently reading</p>
      <h2><a href="${esc(book.continueAt)}">${esc(book.title)}</a></h2>
      ${book.author ? `<p class="home-current-author">${esc(book.author)}</p>` : ""}
      <p class="small">${book.chaptersStarted} ${unitNoun}${book.chaptersStarted === 1 ? "" : "s"} opened · ${book.notes} note${book.notes === 1 ? "" : "s"} · ${minutes < 1 ? "under a minute" : `${minutes} minute${minutes === 1 ? "" : "s"}`}</p>
      ${progressBar(book.progress)}
      <div class="home-current-foot"><span>${pct}% of the reading logged</span><a class="pill" href="${esc(book.continueAt)}">Continue reading →</a></div>
    </div>
  </section>`;
}

function todayCard(assignment) {
  return `<section class="home-card home-current home-today">
    <div class="home-current-copy">
      <p class="k">your club is reading</p>
      <h2><a href="${esc(assignment.readerHref || assignment.href || "")}">${esc(assignment.bookTitle || assignment.book)}</a></h2>
      <p class="home-current-author">${esc(assignment.unit || "")}</p>
      <p class="small">${esc(assignment.section || "your club")}${assignment.due ? ` · due ${esc(dateLabel(assignment.due))}` : ""} · ${assignment.started ? "started" : "not started"}</p>
      ${assignment.note ? `<p class="home-note">${esc(assignment.note)}</p>` : ""}
      <div class="home-current-foot"><a class="pill" href="${esc(assignment.readerHref || assignment.href || "")}">Continue reading →</a></div>
    </div>
  </section>`;
}

const COVER_PALETTE = [
  ["#2f2738", "#17121e", "#f0e6d8", "#d6a95f"],
  ["#7a4b2a", "#2e1a10", "#f5e7ce", "#e8b67a"],
  ["#315a57", "#122321", "#e9f0e5", "#c2b08a"],
  ["#6b2f3a", "#241016", "#f6e4dc", "#e0aa86"],
  ["#3a4568", "#171b2b", "#e9e9f3", "#d2a4c9"],
];

function nextCard(assignments, current) {
  const pending = assignments
    .filter((item) => !item.noted)
    .sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")));
  if (pending.length) {
    const item = pending[0];
    return `<section class="home-card home-next">
      <p class="k">next</p>
      <h2><a href="${esc(item.readerHref || item.href || `/book/${item.book}/1/`)}">${esc(item.unit)}</a></h2>
      <p class="small">${esc(item.section)}${item.due ? ` · due ${esc(dateLabel(item.due))}` : ""} · ${item.started ? "started" : "not started"}</p>
      ${item.note ? `<p class="home-note">${esc(item.note)}</p>` : ""}
      <a class="pill" href="${esc(item.readerHref || item.href || `/book/${item.book}/1/`)}">Open the text →</a>
    </section>`;
  }
  if (current) {
    return `<section class="home-card home-next">
      <p class="k">next</p>
      <h2>Nothing assigned yet.</h2>
      <p>No new reading is waiting. Stay with ${esc(current.title)}, or choose the next text when you are ready.</p>
      <a class="pill" href="/shelf">Browse the shelf →</a>
    </section>`;
  }
  return `<section class="home-card home-next">
    <p class="k">next</p>
    <h2>Choose your first book.</h2>
    <p>The shelf is a library, not a to-do list. Pick one text that looks alive to you.</p>
    <a class="pill" href="/shelf">Browse the shelf →</a>
  </section>`;
}

function homeShelf(books, currentBook) {
  if (!books.length) return "";
  const shown = books.slice(0, 5);
  return `<section class="home-card home-shelf" aria-labelledby="home-shelf-title">
    <div class="home-shelf-head">
      <div><p class="k">your shelf</p><h2 id="home-shelf-title">Books you have opened.</h2></div>
      <a href="/shelf">The whole shelf →</a>
    </div>
    <div class="home-shelf-row">${shown.map((book) => {
      const pct = Math.round(Number(book.progress || 0) * 100);
      const isCurrent = currentBook && book.book === currentBook.book;
      const meta = `${pct}%${book.notes ? ` · ${book.notes} note${book.notes === 1 ? "" : "s"}` : ""}`;
      return `<a class="home-shelf-book${isCurrent ? " current" : ""}" href="${esc(book.continueAt || "#")}" style="${coverVars(book.book || book.title)}"${isCurrent ? ' aria-current="true"' : ""}>
        <span class="home-shelf-cover">
          ${coverArt(book.book || book.title, book.genre)}
          <span class="home-shelf-kicker">${esc(book.genre || "reading")}</span>
          <strong>${esc(book.title)}</strong>
          <em>${esc(book.author || "")}</em>
          <span class="home-shelf-mark" aria-hidden="true">J</span>
        </span>
        <span class="home-shelf-meta"><span class="home-shelf-progress"><i style="width:${pct}%"></i></span><span>${esc(meta)}</span></span>
      </a>`;
    }).join("")}</div>
  </section>`;
}

function achievements(profile, week) {
  const books = profile.books || [];
  const notes = profile.notes || [];
  const minutes = books.reduce((sum, book) => sum + Number(book.minutes || 0), 0);
  const finished = books.filter((book) => Number(book.progress) >= 0.995).length;
  const badges = [];
  if (notes.length) badges.push(`${notes.length} note${notes.length === 1 ? "" : "s"} left`);
  if (minutes) badges.push(`${minutes} minutes read`);
  if (books.length) badges.push(`${books.length} book${books.length === 1 ? "" : "s"} opened`);
  if (finished) badges.push(`${finished} book${finished === 1 ? "" : "s"} finished`);
  if (Number(week?.rating) > 0) badges.push(`${num(week.rating)}/10 this week`);
  return `<section class="home-card home-achievements">
    <p class="k">in the margins</p>
    <h2>${notes.length ? `${notes.length} note${notes.length === 1 ? "" : "s"} in the margins.` : "Your first margin."}</h2>
    <p>Small, real work. Nothing here is a grade.</p>
    <div class="home-badges">${badges.length ? badges.map((badge) => `<span>${esc(badge)}</span>`).join("") : "<span>Your first note starts the record.</span>"}</div>
  </section>`;
}

function componentBar(label, value, max) {
  const score = Number(value || 0);
  const width = Math.max(0, Math.min(100, (score / max) * 100));
  return `<div class="home-bar-row"><span>${esc(label)}</span><span class="home-bar-track"><i style="width:${width.toFixed(1)}%"></i></span><b>${num(score)}<small>/${num(max)}</small></b></div>`;
}

function weeklyRhythm(week) {
  const shanghai = new Date(Date.now() + 8 * 3600000);
  const todayKey = shanghai.toISOString().slice(0, 10);
  const todayIndex = (shanghai.getUTCDay() + 6) % 7;
  const monday = Date.UTC(shanghai.getUTCFullYear(), shanghai.getUTCMonth(), shanghai.getUTCDate() - todayIndex);
  const labels = ["M", "T", "W", "T", "F", "S", "S"];
  const days = labels.map((label, index) => {
    const key = new Date(monday + index * 86400000).toISOString().slice(0, 10);
    return { label, key, today: key === todayKey, seconds: Number(week?.dailySeconds?.[key] || 0) };
  });
  return { days, max: Math.max(1, ...days.map((day) => day.seconds)), active: days.filter((day) => day.seconds > 0).length };
}

function weekCard(week, life, { weekMinutes, weekNotes, idleDays }) {
  const rating = Number(week?.rating || 0);
  const lifeRating = Number(life?.rating || week?.lifetime?.rating || 0);
  const ring = Math.max(0, Math.min(100, rating * 10));
  const rhythm = weeklyRhythm(week);
  const momentum = idleDays >= 999
    ? "Start where you are. Read a few paragraphs and leave one note."
    : idleDays >= 7
      ? "Away for a few days. Fifteen minutes today is enough to restart."
      : idleDays >= 3
        ? "Keep the week safe with one short reading block."
        : "You are on track. Keep the rhythm.";
  return `<section class="home-card home-week">
    <div class="home-week-head"><p class="k">this week</p><span class="home-week-range">Monday — Sunday</span></div>
    <div class="home-week-hero">
      <div class="home-ring" style="--ring:${ring}%" role="img" aria-label="Weekly field note: ${rating ? num(rating) : "not yet"} out of 10">
        <div class="home-ring-inner"><strong>${rating ? num(rating) : "—"}</strong><span>/10</span></div>
      </div>
      <div class="home-week-message">
        <span class="home-week-label">Field note</span>
        <p class="home-momentum">${momentum}</p>
      </div>
    </div>
    <div class="home-week-grid">
      <div><strong>${weekMinutes}</strong><span>minutes</span></div>
      <div><strong>${weekNotes}</strong><span>note${weekNotes === 1 ? "" : "s"}</span></div>
      <div><strong>${lifeRating ? num(lifeRating) : "—"}</strong><span>lifetime</span></div>
    </div>
    <div class="home-rhythm" aria-label="Reading rhythm this week">
      <div class="home-rhythm-head"><span>Reading rhythm</span><span>${rhythm.active} of 7 days</span></div>
      <div class="home-rhythm-days">${rhythm.days.map((day) => {
        const height = day.seconds > 0 ? Math.max(8, Math.round((day.seconds / rhythm.max) * 100)) : 0;
        return `<span class="home-rhythm-day${day.today ? " today" : ""}${day.seconds > 0 ? " has" : ""}" title="${Math.round(day.seconds / 60)} minutes"><span class="home-rhythm-track"><i style="height:${height}%"></i></span><em>${day.label}</em></span>`;
      }).join("")}</div>
    </div>
    <div class="home-week-bars" aria-label="Weekly standing components">
      ${componentBar("Reading", week?.readingScore, 6)}
      ${componentBar("Annotation", week?.annotationScore, 2.5)}
      ${componentBar("Connection", week?.connectionScore, 1.5)}
    </div>
    <a class="home-boost" href="/games/midsummer/">
      <span class="home-boost-kicker">Reading Boost</span>
      <strong>A Midsummer Night's Dream</strong>
      <span class="home-boost-sub">${week?.gameComplete ? "Complete this week · play again" : "Whole play · close reading"}</span>
      <span class="home-boost-cta">${week?.gameComplete ? "Replay the prompt book" : "Enter the prompt book"} <span aria-hidden="true">→</span></span>
    </a>
  </section>`;
}

function recentNotes(notes) {
  const shown = (notes || []).slice(0, 3);
  if (!shown.length) {
    return `<section class="home-card home-notes home-notes-empty">
      <p class="k">in the margins</p>
      <h2>Your first margin.</h2>
      <p>Leave one anchored note and it will appear here, beside the line that started it.</p>
      <a class="pill" href="/shelf">Find a book →</a>
    </section>`;
  }
  return `<section class="home-card home-notes">
    <div class="home-notes-head"><p class="k">in the margins</p><a href="/profile">All notes →</a></div>
    <ul>${shown.map((note) => `<li><blockquote>${esc(note.quote || note.body || "")}</blockquote><p>${esc(note.body && note.quote ? note.body : note.book || "")}</p><span>${esc(note.book || "")}${note.at ? ` · ${esc(dateLabel(note.at))}` : ""}</span></li>`).join("")}</ul>
  </section>`;
}

function heroCover(book) {
  if (!book) return "";
  const pct = Math.round(Number(book.progress || 0) * 100);
  return `<a class="home-hero-cover" href="${esc(book.continueAt)}" aria-label="Continue ${esc(book.title)}" style="${coverVars(book.book || book.title)}">
    ${coverArt(book.book || book.title, book.genre)}
    <span class="home-hero-cover-kicker">${esc(book.genre || "currently reading")}</span>
    <strong>${esc(book.title)}</strong>
    <em>${esc(book.author || "")}</em>
    <span class="home-hero-cover-mark" aria-hidden="true">J</span>
    <span class="home-hero-cover-progress" aria-hidden="true"><i style="width:${pct}%"></i></span>
  </a>`;
}

export function homeView({ profile = { books: [], notes: [] }, assignments = [], week = {}, life = {}, penName = "", monthHtml = "", monthLabel = "", monthOpen = false, picks = [] }) {
  const books = profile.books || [];
  const notes = profile.notes || [];
  const current = books.find((book) => Number(book.progress || 0) < 0.995) || books[0] || null;
  const lastAt = [current?.last, notes[0]?.at].filter(Boolean).sort().pop() || "";
  const idleDays = lastAt ? Math.max(0, Math.floor((Date.now() - new Date(lastAt).getTime()) / 86400000)) : 999;
  const weekMinutes = Number(week.readingMinutes || 0);
  const weekNotes = Number(week.notes || 0) + Number(week.replies || 0);
  const pending = assignments.filter((item) => !item.noted).sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")))[0];
  const todayLabel = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const tally = books.length ? `${books.length} book${books.length === 1 ? "" : "s"} opened · ${notes.length} note${notes.length === 1 ? "" : "s"} in the margins` : "A fresh page";
  return `<style>${HOME_DESK_CSS}</style><script>document.body.classList.add("home-paper-body");</script>
  <div id="home-desk" class="home-page home-paper">
    <header class="home-bar">
      <div class="home-bar-inner">
        <a class="home-brand" href="/home"><span class="home-brand-mark">J</span><span>jollimo<span class="home-brand-dot">.</span></span></a>
        <nav class="home-nav" aria-label="Reading room"><a class="is-on" href="/home" aria-current="page">Reading</a><a href="/class-room">Class room</a><a href="/games/">Reading Boost</a><a href="/shelf">Library</a><a href="/atlas">Atlas</a><a href="/search">Search</a><a href="/join">Join a club</a></nav>
        <div class="home-account"><a href="/profile" class="home-name">${penName ? esc(penName) : "Your reading"}</a><a href="/logout">Sign out</a></div>
      </div>
    </header>
    <header class="home-hero">
      <div class="home-hero-inner">
        <div class="home-hero-copy">
          <p class="kicker">${greeting}, ${penName ? esc(penName) : "reader"} · Reading room</p>
          <h1>Your reading.</h1>
          <p class="home-hero-lede">One book in front of you. The week’s reading, your margins and the next move in one place.</p>
        </div>
        <div class="home-hero-side">
          <div class="home-hero-aside">
            <p class="home-hero-date">${esc(todayLabel)}</p>
            <p class="home-hero-tally">${esc(tally)}</p>
          </div>
          ${heroCover(current)}
        </div>
      </div>
    </header>
    <section class="home-main">
      ${pending ? todayCard(pending) : currentCard(current, picks, { heroCover: Boolean(current) })}
      <aside class="home-side">
        ${weekCard(week, life, { weekMinutes, weekNotes, idleDays })}
      </aside>
      ${pending ? "" : nextCard(assignments, current)}
    </section>
    ${homeShelf(books, current)}
    ${recentNotes(notes)}
    ${monthHtml ? `<details class="home-month" id="month"${monthOpen ? " open" : ""}>
      <summary><span><span class="k">this month</span><strong>${esc(monthLabel)}</strong></span><span class="home-month-hint">Reading wrapped</span></summary>
      <div class="home-month-body">${monthHtml}</div>
    </details>` : ""}
    <section class="home-foot">
      <a href="/shelf">The whole shelf</a>
      <a href="/games/">Reading Boost</a>
      <a href="#month">Your wrapped</a>
      <a href="/leaderboard">Class leaderboard</a>
      <a href="/atlas">Open the Atlas</a>
    </section>
  </div>`;
}
