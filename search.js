/* Jollimo shelf search. Loads one prebuilt index, searches every title, author and line. */
(function () {
  "use strict";
  var index = null;
  var loading = false;
  var wrap, input, panel;

  function esc(value) {
    return String(value).replace(/[<>&"]/g, function (c) {
      return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c];
    });
  }

  function load() {
    if (index || loading) return Promise.resolve();
    loading = true;
    return fetch("/search-index.json", { credentials: "same-origin" })
      .then(function (response) { if (!response.ok) throw new Error("no index"); return response.json(); })
      .then(function (data) { index = data || []; })
      .catch(function () { index = []; })
      .finally(function () { loading = false; });
  }

  function snippet(entry, terms) {
    var text = entry.text || "";
    var lower = text.toLowerCase();
    var at = -1;
    for (var i = 0; i < terms.length; i += 1) {
      var found = lower.indexOf(terms[i]);
      if (found !== -1 && (at === -1 || found < at)) at = found;
    }
    if (at < 0) return text.slice(0, 150) + (text.length > 150 ? "…" : "");
    var start = Math.max(0, at - 55);
    return (start ? "…" : "") + text.slice(start, at + 105) + "…";
  }

  function paint(query) {
    var terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!terms.length) { panel.hidden = true; input.setAttribute("aria-expanded", "false"); return; }
    if (!index) {
      panel.innerHTML = '<p class="search-state">Loading the shelf…</p>';
      panel.hidden = false;
      return;
    }
    var hits = [];
    for (var i = 0; i < index.length; i += 1) {
      var entry = index[i];
      var title = String(entry.title || "").toLowerCase();
      var author = String(entry.author || "").toLowerCase();
      var text = String(entry.text || "").toLowerCase();
      var book = String(entry.book || "").toLowerCase();
      var ok = true;
      var score = 0;
      for (var t = 0; t < terms.length; t += 1) {
        var term = terms[t];
        if (title.indexOf(term) !== -1) score += 8;
        else if (author.indexOf(term) !== -1) score += 5;
        else if (book.indexOf(term) !== -1) score += 3;
        else if (text.indexOf(term) !== -1) score += 1;
        else { ok = false; break; }
      }
      if (ok) hits.push({ entry: entry, score: score });
    }
    hits.sort(function (a, b) { return b.score - a.score || a.entry.title.localeCompare(b.entry.title); });
    hits = hits.slice(0, 20);
    if (!hits.length) {
      panel.innerHTML = '<p class="search-state">No match for “' + esc(query) + '”.</p>';
    } else {
      panel.innerHTML = hits.map(function (hit) {
        var entry = hit.entry;
        return '<a class="search-hit" href="' + esc(entry.href) + '">' +
          '<span class="search-hit-title">' + esc(entry.title) + "</span>" +
          '<span class="search-hit-meta">' + esc(entry.author) + " · " + esc(entry.book) + " · " + esc(entry.genre) + "</span>" +
          '<span class="search-hit-snippet">' + esc(snippet(entry, terms)) + "</span></a>";
      }).join("");
    }
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  function mount() {
    var host = document.querySelector(".wrap") || document.body;
    wrap = document.createElement("div");
    wrap.className = "shelf-search";
    wrap.innerHTML = '<label class="shelf-search-label" for="shelf-search-input">Search the shelf</label>' +
      '<input id="shelf-search-input" type="search" autocomplete="off" placeholder="title, poet, or a line…" aria-expanded="false" aria-controls="shelf-search-results">' +
      '<div class="shelf-search-panel" id="shelf-search-results" hidden></div>';
    var anchor = host.querySelector("header") || host.firstElementChild;
    host.insertBefore(wrap, anchor ? anchor.nextSibling : host.firstChild);
    input = wrap.querySelector("input");
    panel = wrap.querySelector(".shelf-search-panel");
    input.addEventListener("focus", function () { load().then(function () { paint(input.value); }); });
    input.addEventListener("input", function () {
      if (input.value.trim()) load().then(function () { paint(input.value); });
      else { panel.hidden = true; input.setAttribute("aria-expanded", "false"); }
    });
    input.addEventListener("keydown", function (event) {
      if (event.key === "Escape") { panel.hidden = true; input.blur(); }
    });
    document.addEventListener("click", function (event) {
      if (!wrap.contains(event.target)) panel.hidden = true;
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
        event.preventDefault();
        input.focus();
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
