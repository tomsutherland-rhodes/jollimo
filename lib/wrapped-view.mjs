const esc = (value) => String(value ?? "").replace(/[<>&"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function constellation(stats) {
  const books = (stats.bookList || []).filter((book) => book.minutes > 0 || book.notes > 0).slice(0, 9);
  if (!books.length) return "";
  const lensColors = {
    Interpretation: "#b08a4a", Character: "#a78bfa", Narration: "#9bb0d1", Setting: "#d6b36a",
    Structure: "#8ab0bc", Imagery: "#c77d59", Style: "#d19bb0", Theme: "#7fb18a",
    Conflict: "#c96b5c", Pacing: "#b5a36a",
  };
  const fallback = ["#b08a4a", "#9b7bd4", "#7fb18a", "#c77d59", "#8ab0bc"];
  const max = Math.max(1, ...books.map((book) => book.minutes + book.notes * 3));
  const cx = 380;
  const cy = 218;
  const nodes = books.map((book, index) => {
    const angle = -Math.PI / 2 + (index / Math.max(1, books.length)) * Math.PI * 2;
    const distance = books.length === 1 ? 0 : 122 + (index % 3) * 28;
    const x = cx + Math.cos(angle) * distance;
    const y = cy + Math.sin(angle) * distance;
    const radius = 15 + Math.round(((book.minutes + book.notes * 3) / max) * 30);
    return { book, x, y, radius, color: lensColors[book.lens] || fallback[index % fallback.length], lens: book.lens || "Attention" };
  });
  const legend = [...new Map(nodes.map((node) => [node.lens, node.color])).entries()];
  return `<section class="wrapped-constellation wrapped-reveal">
    <div class="wrapped-constellation-copy"><p class="k">the reading constellation</p><h2>What you orbited.</h2><p>Each star is a book. Size is time and attention. Colour is the lens you used most in it.</p><div class="wrapped-legend">${legend.map(([lens, color]) => `<span><i style="background:${color}"></i>${esc(lens)}</span>`).join("")}</div><p class="wrapped-constellation-detail" data-constellation-detail>Hover or tap a star for the book behind it.</p></div>
    <svg viewBox="0 0 760 460" role="group" aria-label="Reading constellation">
      ${books.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="92" class="wrapped-orbit" /><circle cx="${cx}" cy="${cy}" r="140" class="wrapped-orbit" /><circle cx="${cx}" cy="${cy}" r="190" class="wrapped-orbit" />` : ""}
      <circle cx="${cx}" cy="${cy}" r="6" class="wrapped-constellation-core" />
      ${nodes.map((node) => `<line x1="${cx}" y1="${cy}" x2="${node.x}" y2="${node.y}" class="wrapped-constellation-line" />`).join("")}
      ${nodes.map((node) => `<g class="wrapped-constellation-node" tabindex="0" role="button" data-title="${esc(node.book.title)}" data-minutes="${node.book.minutes}" data-notes="${node.book.notes}" data-lens="${esc(node.lens)}">
        <title>${esc(node.book.title)} — ${node.book.minutes} minutes, ${node.book.notes} notes, ${esc(node.lens)}</title>
        <circle cx="${node.x}" cy="${node.y}" r="${node.radius}" fill="${node.color}" class="wrapped-constellation-star" />
        <text x="${node.x}" y="${node.y + node.radius + 17}" text-anchor="middle" class="wrapped-constellation-label">${esc(node.book.title.length > 28 ? `${node.book.title.slice(0, 26)}…` : node.book.title)}</text>
      </g>`).join("")}
    </svg>
  </section>`;
}

function card(kicker, value, label, note = "") {
  return `<article class="wrapped-metric"><p class="k">${esc(kicker)}</p><strong>${esc(value)}</strong><span>${esc(label)}</span>${note ? `<small>${esc(note)}</small>` : ""}</article>`;
}

export function wrapped3dView(stats, { title = "Step into the reading system.", copy = "An optional 3D view of the same books. The 2D constellation below remains the accessible and printable version.", compact = false } = {}) {
  if (!(stats.bookList || []).length) return "";
  const entry = compact ? "" : `<section class="wrapped-3d-entry">
    <div><p class="k">a different way to see it</p><h2>${esc(title)}</h2><p>${esc(copy)}</p></div>
    <button type="button" class="act" id="wrapped-3d-open" aria-expanded="false" aria-controls="wrapped-3d-stage">Explore in 3D</button>
  </section>`;
  const overlay = compact
    ? `<p class="wrapped-3d-caption">${esc(title)}</p><button type="button" class="wrapped-3d-open-inline" id="wrapped-3d-open" aria-expanded="false" aria-controls="wrapped-3d-stage">3D view</button>`
    : "";
  return `<script type="importmap">{"imports":{"three":"/vendor/three/three.module.min.js","three/addons/":"/vendor/three/addons/"}}</script>
  ${entry}
  <section class="wrapped-3d-stage${compact ? " wrapped-3d-compact" : ""}" id="wrapped-3d-stage" hidden aria-label="3D reading constellation">
    ${overlay}
    <canvas aria-hidden="true"></canvas>
    <div class="wrapped-3d-labels"></div>
    <div class="wrapped-3d-hud"><p class="k">your month</p><strong>${esc(stats.monthLabel || "")}</strong><span>${Number(stats.minutes) || 0} minutes · ${Number(stats.books) || 0} books · ${Number(stats.notes) || 0} notes</span></div>
    <p class="wrapped-3d-status" data-wrapped-3d-status>Drag to rotate · scroll to zoom</p>
    <button type="button" class="wrapped-3d-fullscreen" data-wrapped-3d-fullscreen>Full screen</button>
    <button type="button" class="wrapped-3d-close" data-wrapped-3d-close aria-label="Close 3D view">Close 3D</button>
    <script type="application/json" id="wrapped-3d-data">${JSON.stringify({ books: stats.bookList || [] }).replace(/</g, "\\u003c")}</script>
    <script type="module" src="/wrapped-3d.js?v=19" defer></script>
  </section>`;
}

export function wrappedView({ stats, prevMonth = "", nextMonth = "", embedded = false, show3d = true }) {
  const maxDay = Math.max(1, ...stats.days.map((day) => day.minutes));
  const share = `<section class="wrapped-share" id="wrapped-share">
    <p class="k">jollimo · reading wrapped · ${esc(stats.monthLabel)}</p>
    <h2>${esc(stats.penName)}</h2>
    <p class="wrapped-share-persona">${esc(stats.persona)}</p>
    <div class="wrapped-share-stats">
      <span><strong>${stats.minutes}</strong> minutes</span>
      <span><strong>${stats.books}</strong> books</span>
      <span><strong>${stats.notes}</strong> notes</span>
    </div>
    <p class="wrapped-share-foot">Jollimo · a reading shelf</p>
  </section>`;

  const tag = embedded ? "section" : "main";
  return `<${tag} class="wrapped-page${embedded ? " wrapped-embedded" : ""}">
    <header class="wrapped-head">
      <p class="k">reading wrapped · ${esc(stats.monthLabel)}</p>
      <h1>Your reading<br><em>month.</em></h1>
      <p class="wrapped-lede">${stats.hasData ? `${esc(stats.penName)}, this month you left ${plural(stats.notes, "note")} in the margins and spent ${plural(stats.minutes, "minute")} inside books. This is the shape of it.` : `${esc(stats.penName)}, this month's reading is still blank. Read a chapter and come back.`}</p>
      <p class="small"><a href="/profile">← your reading</a>${prevMonth || nextMonth ? ` <span class="wrapped-month-nav">${prevMonth ? `<a href="/wrapped?month=${esc(prevMonth)}">← previous month</a>` : ""}${prevMonth && nextMonth ? " · " : ""}${nextMonth ? `<a href="/wrapped?month=${esc(nextMonth)}">next month →</a>` : ""}</span>` : ""}</p>
    </header>

    ${stats.hasData ? `
    <section class="wrapped-hero">
      <div class="wrapped-persona"><p class="k">your reading character</p><h2>${esc(stats.persona)}</h2><p>${stats.topLens ? `You looked most often through <strong>${esc(stats.topLens)}</strong>.` : "You kept your own counsel in the margins."}</p></div>
      <div class="wrapped-big-number"><strong>${stats.minutes}</strong><span>minutes this month</span></div>
    </section>

    ${show3d ? wrapped3dView(stats) : ""}

    ${constellation(stats)}

    <section class="wrapped-metrics wrapped-reveal">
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
        <p>${stats.topAuthor ? "The name that appeared most in your reading time this month." : "Your next favourite is still ahead."}</p>
      </article>
    </section>

    <section class="wrapped-rhythm wrapped-reveal">
      <div class="wrapped-rhythm-head"><div><p class="k">the shape of the month</p><h2>When you read.</h2></div><span>${plural(stats.activeDays, "active day")} · ${plural(stats.streak, "day")} longest streak</span></div>
      <div class="wrapped-days" role="img" aria-label="Daily reading minutes in ${esc(stats.monthLabel)}">
        ${stats.days.map((day) => `<div class="wrapped-day"><span class="wrapped-day-bar" style="height:${Math.max(3, Math.round(day.minutes / maxDay * 100))}%"></span><small>${day.day === 1 || day.day % 5 === 0 ? day.day : ""}</small><b>${day.minutes || ""}</b></div>`).join("")}
      </div>
    </section>

    <section class="wrapped-best wrapped-reveal">
      <div><p class="k">the day you stayed longest</p><h2>${stats.bestDay ? esc(stats.bestDay.label) : "A day still to come"}</h2></div>
      <strong>${stats.bestDay ? `${stats.bestDay.minutes}m` : "—"}</strong>
    </section>

    ${stats.line ? `<section class="wrapped-quote wrapped-reveal"><p class="k">a line you wrote</p><blockquote>“${esc(stats.line)}”</blockquote></section>` : ""}

    <section class="wrapped-actions wrapped-reveal">
      <button type="button" class="act" id="wrapped-download" data-name="${esc(stats.penName)}" data-month="${esc(stats.monthLabel)}" data-persona="${esc(stats.persona)}" data-minutes="${stats.minutes}" data-books="${stats.books}" data-notes="${stats.notes}" data-nodes="${esc(JSON.stringify((stats.bookList || []).slice(0, 9).map((book) => ({ t: book.title, m: book.minutes, n: book.notes, l: book.lens }))))}">Download share card</button>
      <button type="button" class="ghost" id="wrapped-print">Print</button>
      <p class="small">Private to you. Nothing here changes your reading score.</p>
    </section>
    ${share}
    ` : `<section class="wrapped-empty"><h2>Nothing to wrap yet.</h2><p>Open a book, read a few paragraphs, and leave one note. Your month starts there.</p><p><a class="pill" href="/">Find a book →</a></p></section>`}

    <script is:inline>
      (() => {
        const page = document.querySelector(".wrapped-page");
        const reveal = [...document.querySelectorAll(".wrapped-reveal")];
        if (page && reveal.length) {
          page.classList.add("wrapped-ready");
          if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            reveal.forEach((node) => node.classList.add("is-visible"));
          } else {
            const observer = new IntersectionObserver((entries) => {
              entries.forEach((entry) => { if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); } });
            }, { threshold: 0.12 });
            reveal.forEach((node) => observer.observe(node));
            window.setTimeout(() => reveal.forEach((node) => node.classList.add("is-visible")), 1400);
          }
        }
        document.getElementById("wrapped-print")?.addEventListener("click", () => window.print());
        const detail = document.querySelector("[data-constellation-detail]");
        for (const node of document.querySelectorAll(".wrapped-constellation-node")) {
          const show = () => {
            if (!detail) return;
            const minutes = Number(node.dataset.minutes) || 0;
            const notes = Number(node.dataset.notes) || 0;
            detail.textContent = node.dataset.title + " · " + minutes + " min · " + notes + " note" + (notes === 1 ? "" : "s") + " · " + node.dataset.lens;
          };
          node.addEventListener("mouseenter", show);
          node.addEventListener("focus", show);
          node.addEventListener("click", show);
        }
        document.getElementById("wrapped-download")?.addEventListener("click", async (event) => {
          const button = event.currentTarget;
          const canvas = document.createElement("canvas");
          canvas.width = 1080; canvas.height = 1350;
          const ctx = canvas.getContext("2d");
          const ink = "#1b1712", brass = "#8a6226", paper = "#f4ecdc", muted = "#6b6152";
          ctx.fillStyle = paper; ctx.fillRect(0, 0, 1080, 1350);
          ctx.strokeStyle = "rgba(27,23,18,.16)"; ctx.lineWidth = 2; ctx.strokeRect(42, 42, 996, 1266);
          ctx.fillStyle = brass; ctx.font = "600 24px ui-sans-serif, system-ui, sans-serif"; ctx.fillText("JOLLIMO · READING WRAPPED · " + button.dataset.month, 92, 138);
          ctx.fillStyle = ink; ctx.font = "400 72px Georgia, serif"; ctx.fillText(button.dataset.name, 92, 270);
          ctx.fillStyle = brass; ctx.font = "italic 54px Georgia, serif"; ctx.fillText(button.dataset.persona, 92, 345);
          ctx.strokeStyle = "rgba(27,23,18,.18)"; ctx.beginPath(); ctx.moveTo(92, 420); ctx.lineTo(988, 420); ctx.stroke();
          const stats = [[button.dataset.minutes, "MINUTES"], [button.dataset.books, "BOOKS"], [button.dataset.notes, "NOTES"]];
          stats.forEach(([value, label], index) => { const x = 92 + index * 310; ctx.fillStyle = ink; ctx.font = "400 112px Georgia, serif"; ctx.fillText(value, x, 620); ctx.fillStyle = muted; ctx.font = "600 22px ui-sans-serif, system-ui, sans-serif"; ctx.fillText(label, x, 660); });
          let nodes = [];
          try { nodes = JSON.parse(button.dataset.nodes || "[]"); } catch {}
          if (nodes.length) {
            const cx = 540, cy = 850, max = Math.max(1, ...nodes.map((node) => (Number(node.m) || 0) + (Number(node.n) || 0) * 3));
            const colors = ["#8a6226", "#6d28a8", "#43725a", "#a65f3f", "#527d8d"];
            ctx.strokeStyle = "rgba(27,23,18,.14)"; ctx.lineWidth = 1;
            nodes.forEach((node, index) => { const a = -Math.PI / 2 + (index / Math.max(1, nodes.length)) * Math.PI * 2; const x = cx + Math.cos(a) * 150; const y = cy + Math.sin(a) * 105; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = colors[index % colors.length]; ctx.beginPath(); ctx.arc(x, y, 10 + ((Number(node.m) || 0) + (Number(node.n) || 0) * 3) / max * 22, 0, Math.PI * 2); ctx.fill(); });
            ctx.fillStyle = ink; ctx.font = "600 18px ui-sans-serif, system-ui, sans-serif"; ctx.fillText("YOUR READING CONSTELLATION", 92, 740);
          }
          ctx.fillStyle = muted; ctx.font = "italic 32px Georgia, serif"; ctx.fillText("A month of reading, kept.", 92, 1110);
          ctx.fillStyle = brass; ctx.font = "600 20px ui-sans-serif, system-ui, sans-serif"; ctx.fillText("JOLLIMO · A READING SHELF", 92, 1210);
          canvas.toBlob((blob) => { if (!blob) return; const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "jollimo-wrapped-" + button.dataset.month.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".png"; link.click(); URL.revokeObjectURL(link.href); }, "image/png");
        });
      })();
    </script>
  </${tag}>`;
}
