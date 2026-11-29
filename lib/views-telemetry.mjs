// TEACHER TELEMETRY — what a teacher needs to decide where to stand.
//
// Three questions, in the order a teacher asks them:
//   1. Is the room reading right now?      → tiles: active, minutes, finished, notes, missing notes
//   2. Where is it going wrong?             → chapters: who started, who finished, where they stall
//   3. What does today look like?            → activity, hour by hour, from the event log
//
// Nothing on this page is a judgement of a child. It counts attention and it names the chapter where attention stops.

export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const fmtMinutes = (seconds) => {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

export function tilesHtml(tiles) {
  const tile = (label, value, hint, tone = "") => `
    <div class="tile ${tone}">
      <p class="tile-value">${esc(value)}</p>
      <p class="tile-label">${esc(label)}</p>
      ${hint ? `<p class="tile-hint">${esc(hint)}</p>` : ""}
    </div>`;
  return `<section class="tiles">
    ${tile("reading now", tiles.activeNow, "in the last 15 minutes", tiles.activeNow ? "live" : "")}
    ${tile("minutes read", fmtMinutes(tiles.secondsToday), "time actually credited")}
    ${tile("chapters finished", tiles.complete, "blocks cleared and a note anchored")}
    ${tile("notes written", tiles.notes, "each on a quoted line")}
    ${tile("need a note", tiles.needNote, "blocks cleared, nothing said yet", tiles.needNote ? "warn" : "")}
  </section>`;
}

/** Hour-by-hour reading, as bars. An empty log is shown as empty rather than as a flat line pretending to be data. */
export function activityHtml(hours) {
  if (!hours.length) {
    return `<p class="small">No activity recorded yet. The log fills as readers read — one line per beat, note and sign-in.</p>`;
  }
  const max = Math.max(...hours.map((h) => h.seconds), 1);
  const bars = hours
    .map((h) => {
      const height = Math.max(2, Math.round((h.seconds / max) * 64));
      return `<span class="bar-col" title="${esc(h.label)} — ${fmtMinutes(h.seconds)} read, ${h.events} beats">
        <i style="height:${height}px"></i><b>${esc(h.hour)}</b>
      </span>`;
    })
    .join("");
  return `<div class="bars">${bars}</div>`;
}

export function chaptersHtml(chapters) {
  return `
  <table class="grid">
    <thead><tr><th>chapter</th><th>started</th><th>finished</th><th>median progress</th><th>most stop at</th><th>notes</th></tr></thead>
    <tbody>
    ${chapters
      .map(
        (c) => `<tr>
      <td>${esc(c.unit)}</td>
      <td>${c.started}</td>
      <td>${c.complete}</td>
      <td>${Math.round(c.medianPos * 100)}%</td>
      <td>${c.stallLeaf === null ? "—" : `block ${c.stallLeaf + 1}`}${c.stallCount ? ` <span class="small">(${c.stallCount})</span>` : ""}</td>
      <td>${c.notes}</td>
    </tr>`,
      )
      .join("")}
    </tbody>
  </table>`;
}

export function telemetryView({ tiles, chapters, hours, readers, books = [] }) {
  return `
  <header class="head console">
    <p class="k">telemetry · teacher</p>
    <h1>Where the reading is actually happening.</h1>
    <p class="lede">Counts of attention, not judgements. Codes only — the mapping to names stays on the school machine.</p>
  </header>

  ${tilesHtml(tiles)}

  <section class="panel">
    <h2 class="k">today, hour by hour</h2>
    ${activityHtml(hours)}
  </section>
  ${books.length ? `<section class="panel">
    <h2 class="k">books read on the shelf</h2>
    <table class="grid">
      <thead><tr><th>book</th><th>readers</th><th>chapters opened</th><th>progress</th><th>minutes</th></tr></thead>
      <tbody>${books
        .map(
          (book) =>
            `<tr><td>${esc(book.title)}</td><td>${book.readers}</td><td>${book.chapters}</td><td>${Math.round(book.progress * 100)}%</td><td>${book.minutes}</td></tr>`,
        )
        .join("")}</tbody>
    </table>
    <p class="small">These are the books on the shelf, read through their own pages — not the door's built-in reader.</p>
  </section>` : ""}


  <section class="panel">
    <h2 class="k">chapter by chapter</h2>
    ${chaptersHtml(chapters)}
    <p class="small">“Most stop at” is the first block a reader has not cleared — the place to teach from tomorrow.</p>
  </section>

  <section class="panel">
    <h2 class="k">who needs you</h2>
    <table class="grid">
      <thead><tr><th>code</th><th>chapter</th><th>progress</th><th>minutes left</th><th>last seen</th></tr></thead>
      <tbody>
      ${readers
        .slice(0, 12)
        .map(
          (r) => `<tr class="${r.flags.length ? "flag" : ""}">
        <td><a href="reader?id=${esc(r.id)}">${esc(r.code)}</a></td>
        <td>${esc(r.current.unit)}</td>
        <td>${Math.round(r.current.pos * 100)}%</td>
        <td>${r.minutes > 0 ? r.minutes + " min" : "—"}</td>
        <td>${r.at ? esc(String(r.at).slice(11, 16)) : "—"}</td>
      </tr>`,
        )
        .join("")}
      </tbody>
    </table>
    <p class="small"><a href="export.csv">Download the class as CSV</a> — one row per reader per chapter.</p>
  </section>

  <p class="small"><a href="console">← back to the console</a></p>`;
}
