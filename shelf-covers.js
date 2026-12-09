/* Shelf covers: CC0 paintings from the Cleveland Museum of Art. */
(function () {
  "use strict";

  function esc(value) {
    return String(value || "").replace(/[<>&"']/g, function (char) {
      return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function initials(value) {
    var words = String(value || "").replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "J";
    return (words[0].charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : "")).toUpperCase();
  }

  function fallback(cover, title, author) {
    var style = getComputedStyle(cover);
    var a = style.getPropertyValue("--cover-a").trim() || "#23303a";
    var b = style.getPropertyValue("--cover-b").trim() || "#0e151a";
    var ink = style.getPropertyValue("--cover-ink").trim() || "#f4ecdd";
    var mark = initials(author || title);
    var span = document.createElement("span");
    span.className = "cover-art cover-fallback";
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = '<svg viewBox="0 0 300 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<rect width="300" height="440" fill="' + a + '"/>' +
      '<path d="M0 300L300 220L300 440L0 440Z" fill="' + b + '" opacity=".65"/>' +
      '<text x="282" y="330" text-anchor="end" font-family="Georgia,serif" font-size="170" fill="' + ink + '" fill-opacity=".1">' + esc(mark) + '</text>' +
      '<line x1="20" y1="70" x2="280" y2="70" stroke="' + ink + '" stroke-opacity=".2"/>' +
      '<circle cx="242" cy="112" r="24" fill="none" stroke="' + ink + '" stroke-opacity=".35"/>' +
      '</svg>';
    cover.insertBefore(span, cover.firstChild);
  }

  function credit(paintings) {
    var grids = document.querySelectorAll(".shelf-grid");
    if (!grids.length) return;
    var note = document.createElement("p");
    note.className = "cover-painting-credit";
    note.innerHTML = 'Cover paintings: public-domain, CC0 works from <a href="https://www.clevelandart.org/open-access" target="_blank" rel="noopener">The Cleveland Museum of Art</a>.';
    grids[grids.length - 1].after(note);
  }

  async function paint() {
    var covers = Array.from(document.querySelectorAll(".cover"));
    if (!covers.length) return;
    var paintings = [];
    try {
      var response = await fetch("/covers/paintings.json", { credentials: "same-origin" });
      if (response.ok) paintings = await response.json();
    } catch {}
    if (!Array.isArray(paintings) || !paintings.length) {
      covers.forEach(function (cover) {
        if (cover.querySelector(".cover-art")) return;
        var title = cover.querySelector(".cover-title");
        var author = cover.querySelector(".cover-author");
        var titleText = title && title.textContent;
        var authorText = author && author.textContent;
        if (/^(poet|author|playwright|writer)$/i.test(String(authorText || "").trim())) authorText = titleText;
        fallback(cover, titleText, authorText);
      });
      return;
    }

    covers.forEach(function (cover, index) {
      if (cover.querySelector(".cover-art")) return;
      var painting = paintings[index % paintings.length];
      var title = cover.querySelector(".cover-title");
      var author = cover.querySelector(".cover-author");
      var titleText = title && title.textContent;
      var authorText = author && author.textContent;
      if (/^(poet|author|playwright|writer)$/i.test(String(authorText || "").trim())) authorText = titleText;
      var span = document.createElement("span");
      span.className = "cover-art cover-painting";
      span.setAttribute("aria-hidden", "true");
      span.title = painting.title + " — " + painting.artist + " · " + painting.museum;
      var img = document.createElement("img");
      img.src = painting.file;
      img.alt = "";
      img.decoding = "async";
      img.loading = index < 12 ? "eager" : "lazy";
      img.addEventListener("error", function () {
        span.remove();
        if (!cover.querySelector(".cover-art")) fallback(cover, titleText, authorText);
      }, { once: true });
      span.appendChild(img);
      cover.insertBefore(span, cover.firstChild);
    });
    credit(paintings);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint);
  else paint();
})();
