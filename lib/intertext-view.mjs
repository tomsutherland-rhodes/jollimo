// Intertext picker and link detail. Links are human-authored, never inferred.
const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[char]));
const relLabel = { echo: "echo", source: "source", answer: "answer", translation: "translation", adaptation: "adaptation" };

export function intertextPickerView({ catalogue = [] } = {}) {
  const rows = catalogue
    .flatMap((book) => (book.units || []).map((unit) => ({
      book: book.slug,
      title: book.title,
      author: book.author,
      genre: book.genre,
      unit: unit.title,
      index: unit.index,
      href: `/book/${encodeURIComponent(book.slug)}/${unit.index}/?link=1`,
      search: `${book.title} ${book.author} ${unit.title}`.toLowerCase(),
    })))
    .sort((a, b) => a.title.localeCompare(b.title) || a.index - b.index);
  return `<div class="intertext-picker">
    <header class="intertext-head">
      <p class="kicker">make a connection</p>
      <h1>Link two passages.</h1>
      <p class="lede">Choose the text you want to connect to. Then select the passage on its page. The link belongs to you, and both passages stay attached.</p>
    </header>
    <section class="intertext-source" id="intertext-source-preview" aria-live="polite">
      <p class="small">Reading your selected passage…</p>
    </section>
    <section class="intertext-targets">
      <div class="intertext-search"><label for="intertext-search">Find a text</label><input id="intertext-search" type="search" placeholder="Search title, author or poem…" autocomplete="off"></div>
      <p class="small" id="intertext-count">${rows.length} texts</p>
      <ul class="intertext-list" id="intertext-list">
        ${rows.map((row) => `<li data-search="${esc(row.search)}" data-book="${esc(row.book)}" data-unit="${esc(row.unit)}"><a href="${esc(row.href)}"><strong>${esc(row.title)}</strong><span>${esc(row.author)}${row.unit !== row.title ? ` · ${esc(row.unit)}` : ""}</span></a></li>`).join("")}
      </ul>
      <p class="small" id="intertext-empty" hidden>No text matches that search.</p>
    </section>
    <script>
      (function () {
        var raw = null;
        try { raw = sessionStorage.getItem("jollimo-intertext-draft"); } catch (error) {}
        var draft = null;
        try { draft = raw ? JSON.parse(raw) : null; } catch (error) {}
        var preview = document.getElementById("intertext-source-preview");
        var search = document.getElementById("intertext-search");
        var count = document.getElementById("intertext-count");
        var empty = document.getElementById("intertext-empty");
        var items = Array.prototype.slice.call(document.querySelectorAll("#intertext-list li"));
        if (!draft || !draft.quote) {
          preview.innerHTML = '<p class="k">no passage selected</p><p>Go back to a text, select a passage, and choose <strong>Link to another text</strong>.</p><p><a class="pill" href="/shelf">Find a text →</a></p>';
          return;
        }
        var safe = function (value) { return String(value == null ? "" : value).replace(/[<>&"]/g, function (c) { return ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]; }); };
        preview.innerHTML = '<p class="k">your passage</p><blockquote>“' + safe(draft.quote) + '”</blockquote><p class="small">From ' + safe(draft.book) + ' · ' + safe(draft.unit) + '</p>';
        items.forEach(function (item) {
          if (item.getAttribute("data-book") === draft.book && item.getAttribute("data-unit") === draft.unit) item.hidden = true;
        });
        var visible = items.filter(function (item) { return !item.hidden; });
        count.textContent = visible.length + " texts";
        search.addEventListener("input", function () {
          var q = search.value.trim().toLowerCase();
          var shown = 0;
          items.forEach(function (item) {
            var show = !item.hidden && (!q || (item.getAttribute("data-search") || "").indexOf(q) !== -1);
            item.hidden = !show || item.getAttribute("data-book") === draft.book && item.getAttribute("data-unit") === draft.unit;
            if (!item.hidden) shown += 1;
          });
          count.textContent = shown + " texts";
          empty.hidden = shown !== 0;
        });
      })();
    </script>
  </div>`;
}

export function intertextDetailView({ link, sourceTitle, targetTitle, sourceAuthor = "", targetAuthor = "", penName = "a reader", sourceHref = "", targetHref = "" }) {
  return `<div class="intertext-detail">
    <header class="intertext-head">
      <p class="kicker">a link made by a reader</p>
      <h1>Two passages, held together.</h1>
      <p class="lede">${esc(penName)} chose the relation and named the evidence. This is a reading, not a verdict.</p>
    </header>
    <section class="intertext-link-meta"><span class="relation">${esc(relLabel[link.relation] || link.relation)}</span><span>${esc(sourceTitle)} → ${esc(targetTitle)}</span></section>
    <div class="intertext-sides">
      <figure class="intertext-side">
        <p class="k">from ${esc(sourceTitle)}${sourceAuthor ? ` · ${esc(sourceAuthor)}` : ""}</p>
        <blockquote>“${esc(link.source_quote)}”</blockquote>
        <figcaption><a href="${esc(sourceHref || `/book/${encodeURIComponent(link.source_book)}/1/`)}">Open the text →</a></figcaption>
      </figure>
      <figure class="intertext-side">
        <p class="k">to ${esc(targetTitle)}${targetAuthor ? ` · ${esc(targetAuthor)}` : ""}</p>
        <blockquote>“${esc(link.target_quote)}”</blockquote>
        <figcaption><a href="${esc(targetHref || `/book/${encodeURIComponent(link.target_book)}/1/`)}">Open the text →</a></figcaption>
      </figure>
    </div>
    <section class="intertext-evidence"><p class="k">the evidence</p><p>${esc(link.evidence)}</p></section>
    <p class="small"><a href="/home">← your reading</a></p>
  </div>`;
}
