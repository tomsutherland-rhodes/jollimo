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
  var readingBody = document.querySelector(".reading-body");
  var setReadingHref = readingBody && readingBody.dataset.book && readingBody.dataset.unit
    ? "/console?view=reading&set=" + encodeURIComponent(readingBody.dataset.book + "::" + readingBody.dataset.unit) + "#set-reading"
    : "";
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
    (setReadingHref ? '<a class="rb-btn rb-set-reading" href="' + setReadingHref + '" title="Steward: set this text as class reading">Set as reading</a>' : "") +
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

  // Reading progress + a local resume point. This is device-local, not a
  // reading score and not visible to the teacher.
  var progress = document.createElement("div");
  progress.className = "reading-progress";
  progress.setAttribute("aria-hidden", "true");
  progress.innerHTML = "<span></span>";
  document.body.appendChild(progress);
  var fill = progress.firstChild;
  var storageKey = "jollimo:last-read";
  var book = document.querySelector(".unit h1")?.textContent || document.title;
  var bookLink = document.querySelector("header.top a");
  var bookTitle = bookLink ? bookLink.textContent.trim() : "";
  var saveTimer = 0;

  function scrollable() {
    return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  }
  function position() {
    return Math.min(1, Math.max(0, window.scrollY / scrollable()));
  }
  function update() {
    fill.style.width = (position() * 100).toFixed(2) + "%";
  }
  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        href: window.location.pathname,
        title: book,
        book: bookTitle,
        percent: Math.round(position() * 100),
        at: Date.now()
      }));
    } catch (error) {}
  }
  function remember() {
    update();
    if (saveTimer) return;
    saveTimer = window.setTimeout(function () { saveTimer = 0; save(); }, 900);
  }
  window.addEventListener("scroll", remember, { passive: true });
  window.addEventListener("pagehide", save);
  window.addEventListener("beforeunload", save);
  update();

  try {
    var last = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (last && last.href === window.location.pathname && last.percent >= 8) {
      var resume = document.createElement("button");
      resume.type = "button";
      resume.className = "reading-resume";
      resume.textContent = "Resume at " + last.percent + "%";
      resume.addEventListener("click", function () {
        window.scrollTo({ top: scrollable() * (last.percent / 100), behavior: "smooth" });
        resume.remove();
      });
      document.body.appendChild(resume);
    }
  } catch (error) {}

  document.addEventListener("keydown", function (event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
    if (event.key === "ArrowLeft" && prev) { window.location.href = prev.getAttribute("href"); }
    if (event.key === "ArrowRight" && next) { window.location.href = next.getAttribute("href"); }
  });
})();

/* Strict print preflight: never print a quietly incomplete reading sheet. */
(function () {
  "use strict";
  if (typeof window.print !== "function") return;
  var originalPrint = window.print.bind(window);
  var bypass = false;
  var panel = null;

  function closePanel() {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
  }

  function showIssues(issues) {
    closePanel();
    panel = document.createElement("div");
    panel.className = "print-check";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "print-check-title");
    var list = issues.map(function (issue) { return "<li>" + issue.replace(/[<>&]/g, function (c) { return { "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]; }) + "</li>"; }).join("");
    panel.innerHTML = '<div class="print-check-box"><p class="k">pdf preflight</p><h2 id="print-check-title">This sheet is not complete.</h2><p>The print was stopped so nothing is silently missing.</p><ul>' + list + '</ul><div class="print-check-actions"><button type="button" class="act" data-print-anyway>Print anyway</button><button type="button" class="ghost" data-print-cancel>Cancel</button></div></div>';
    document.body.appendChild(panel);
    panel.querySelector("[data-print-cancel]").addEventListener("click", closePanel);
    panel.querySelector("[data-print-anyway]").addEventListener("click", function () {
      bypass = true;
      closePanel();
      originalPrint();
    });
    panel.querySelector("[data-print-anyway]").focus();
  }

  async function preflight() {
    var issues = [];
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
      if (document.fonts.status && document.fonts.status !== "loaded") issues.push("Some fonts did not finish loading.");
    }
    var images = Array.prototype.slice.call(document.images || []);
    var broken = images.filter(function (img) { return !img.complete || !img.naturalWidth; });
    if (broken.length) issues.push(broken.length + " image" + (broken.length === 1 ? " is" : "s are") + " missing or still loading.");
    var bodyText = (document.querySelector(".text") || document.body).innerText || "";
    if (!bodyText.trim()) issues.push("No reading text is present.");
    if (bodyText.indexOf("\uFFFD") !== -1) issues.push("Some characters could not be rendered by the available fonts.");
    if (document.querySelectorAll(".text p").length === 0) issues.push("The reading text has no paragraphs.");
    return issues;
  }

  window.print = function () {
    if (bypass) { bypass = false; return originalPrint(); }
    preflight().then(function (issues) {
      if (issues.length) showIssues(issues);
      else { bypass = true; originalPrint(); }
    }).catch(function () {
      showIssues(["The print check could not complete."]);
    });
  };
})();
