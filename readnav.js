/* Reading navigation: a sticky rail, labelled pager cards, keyboard arrows. */
(function () {
  "use strict";
  var pager = document.querySelector(".pager");
  var unit = document.querySelector(".unit");
  if (!pager || !unit) return;
  var links = Array.prototype.slice.call(pager.querySelectorAll("a"));
  var prev = links[0] || null;
  var next = links[1] || null;
  var header = document.querySelector("header.top");
  var contents = header ? header.querySelector('span a[href$="index.html"]') : null;
  var banner = document.querySelector(".chapter-banner");
  var host = unit.parentNode;
  if (!host) return;
  if (contents) {
    // The sticky rail owns Contents; the masthead keeps only Shelf.
    var after = contents.nextSibling;
    if (after && after.nodeType === 3 && after.textContent.trim() === "·") after.remove();
    contents.remove();
  }

  function label(link) {
    return link ? link.textContent.replace(/[←→]/g, "").trim() : "";
  }

  var nav = document.createElement("nav");
  nav.className = "reading-bar";
  nav.setAttribute("aria-label", "Reading navigation");
  nav.innerHTML =
    (contents ? '<a class="rb-btn" href="' + contents.getAttribute("href") + '">Contents</a>' : "") +
    (prev ? '<a class="rb-btn rb-prev" href="' + prev.getAttribute("href") + '" rel="prev" aria-label="Previous chapter: ' + label(prev).replace(/"/g, "&quot;") + '"><span aria-hidden="true">←</span> ' + label(prev) + "</a>" : "") +
    '<span class="rb-current">' + (document.querySelector(".unit h1")?.textContent || "Chapter") + "</span>" +
    (next ? '<a class="rb-btn rb-next" href="' + next.getAttribute("href") + '" rel="next" aria-label="Next chapter: ' + label(next).replace(/"/g, "&quot;") + '">' + label(next) + ' <span aria-hidden="true">→</span></a>' : "") +
    (document.querySelector("#class-room") ? '<a class="rb-btn rb-notes" href="#class-room">Notes</a>' : "");

  host.insertBefore(nav, banner ? banner.nextSibling : unit);

  var notesLink = nav.querySelector(".rb-notes");
  if (notesLink) {
    notesLink.addEventListener("click", function (event) {
      var firstNote = document.querySelector(".field-margin .line-note, .line-notes .line-note");
      if (firstNote) {
        event.preventDefault();
        firstNote.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  pager.classList.add("reading-pager");
  links.forEach(function (link, index) {
    link.classList.add("pager-card");
    var small = document.createElement("small");
    small.textContent = index === 0 ? "Previous" : "Next";
    link.insertBefore(small, link.firstChild);
  });

  document.addEventListener("keydown", function (event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
    if (event.key === "ArrowLeft" && prev) { window.location.href = prev.getAttribute("href"); }
    if (event.key === "ArrowRight" && next) { window.location.href = next.getAttribute("href"); }
  });
})();
