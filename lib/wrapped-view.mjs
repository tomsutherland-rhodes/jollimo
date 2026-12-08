const esc = (value) => String(value ?? "").replace(/[<>&"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function card(kicker, value, label, note = "") {
  return `<article class="wrapped-metric"><p class="k">${esc(kicker)}</p><strong>${esc(value)}</strong><span>${esc(label)}</span>${note ? `<small>${esc(note)}</small>` : ""}</article>`;
}

export function wrappedView({ stats, year }) {
  const maxMonth = Math.max(1, ...stats.months.map((month) => month.minutes));
  const share = `<section class="wrapped-share" id="wrapped-share">
    <p class="k">jollimo · reading wrapped · ${esc(year)}</p>
    <h2>${esc(stats.penName)}</h2>
    <p class="wrapped-share-persona">${esc(stats.persona)}</p>
    <div class="wrapped-share-stats">
      <span><strong>${stats.minutes}</strong> minutes</span>
      <span><strong>${stats.books}</strong> books</span>
      <span><strong>${stats.notes}</strong> notes</span>
    </div>
    <p class="wrapped-share-foot">Jollimo · a reading shelf</p>
  </section>`;

  return `<main class="wrapped-page">
    <header class="wrapped-head">
      <p class="k">reading wrapped · ${esc(year)}</p>
      <h1>Your reading<br><em>year.</em></h1>
      <p class="wrapped-lede">${stats.hasData ? `${esc(stats.penName)}, you left ${plural(stats.notes, "note")} in the margins and spent ${plural(stats.minutes, "minute")} inside books. This is the shape of it.` : `${esc(stats.penName)}, your reading year is still blank. Read a chapter and come back.`}</p>
      <p class="small"><a href="/profile">← your reading</a></p>
    </header>

    ${stats.hasData ? `
    <section class="wrapped-hero">
      <div class="wrapped-persona"><p class="k">your reading character</p><h2>${esc(stats.persona)}</h2><p>${stats.topLens ? `You looked most often through <strong>${esc(stats.topLens)}</strong>.` : "You kept your own counsel in the margins."}</p></div>
      <div class="wrapped-big-number"><strong>${stats.minutes}</strong><span>minutes read</span></div>
    </section>

    <section class="wrapped-metrics">
      ${card("the shelf", stats.books, "books opened", plural(stats.chapters, "chapter"))}
      ${card("the margin", stats.notes, "notes left", stats.checkpoints ? `${plural(stats.checkpoints, "checkpoint")} saved` : "no checkpoints yet")}
      ${card("the argument", stats.claims, "claims filed", stats.challenges ? `${plural(stats.challenges, "challenge")} answered` : "the room stayed quiet")}
      ${card("the dictionary", stats.glosses, "words carried", stats.topWord ? `“${stats.topWord}” most often` : "no glosses yet")}
    </section>

    <section class="wrapped-grid">
      <article class="wrapped-story">
        <p class="k">the book that held you</p>
        ${stats.topBook ? `<h2>${esc(stats.topBook.title)}</h2><p class="wrapped-author">${esc(stats.topBook.author)}</p><p>${stats.topBook.minutes ? `${plural(stats.topBook.minutes, "minute")} with this one` : "You left your thinking here."}${stats.topBook.notes ? ` · ${plural(stats.topBook.notes, "note")}` : ""}</p>` : `<h2>No single book yet.</h2><p>Your reading was spread across the shelf.</p>`}
      </article>
      <article class="wrapped-story">
        <p class="k">the author you kept</p>
        <h2>${esc(stats.topAuthor || "Still choosing")}</h2>
        <p>${stats.topAuthor ? "The name that appeared most in your reading time." : "Your next favourite is still ahead."}</p>
      </article>
    </section>

    <section class="wrapped-rhythm">
      <div class="wrapped-rhythm-head"><div><p class="k">the shape of the year</p><h2>When you read.</h2></div><span>${plural(stats.activeDays, "active day")} · ${plural(stats.streak, "day")} longest streak</span></div>
      <div class="wrapped-months" role="img" aria-label="Monthly reading minutes">
        ${stats.months.map((month) => `<div class="wrapped-month"><span class="wrapped-bar" style="height:${Math.max(3, Math.round(month.minutes / maxMonth * 100))}%"></span><small>${esc(month.label.slice(0, 3))}</small><b>${month.minutes || ""}</b></div>`).join("")}
      </div>
    </section>

    <section class="wrapped-best">
      <div><p class="k">the day you stayed longest</p><h2>${stats.bestDay ? esc(stats.bestDay.label) : "A day still to come"}</h2></div>
      <strong>${stats.bestDay ? `${stats.bestDay.minutes}m` : "—"}</strong>
    </section>

    ${stats.line ? `<section class="wrapped-quote"><p class="k">a line you wrote</p><blockquote>“${esc(stats.line)}”</blockquote></section>` : ""}

    <section class="wrapped-actions">
      <button type="button" class="act" id="wrapped-print">Print / save your card</button>
      <p class="small">Private to you. Nothing here changes your reading score.</p>
    </section>
    ${share}
    ` : `<section class="wrapped-empty"><h2>Nothing to wrap yet.</h2><p>Open a book, read a few paragraphs, and leave one note. Your reading year starts there.</p><p><a class="pill" href="/">Find a book →</a></p></section>`}

    <script is:inline>
      document.getElementById("wrapped-print")?.addEventListener("click", () => window.print());
    </script>
  </main>`;
}
