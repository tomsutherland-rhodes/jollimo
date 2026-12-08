/* Device-local “continue reading” card for the shelf. */
(function () {
  "use strict";
  try {
    var last = JSON.parse(localStorage.getItem("jollimo:last-read") || "null");
    if (!last || !last.href || !last.title) return;
    var host = document.querySelector(".shelf-stats");
    if (!host) return;
    var card = document.createElement("section");
    card.className = "continue-reading";
    card.setAttribute("aria-label", "Continue reading");
    var book = document.createElement("p");
    book.className = "continue-kicker";
    book.textContent = "Continue reading";
    var title = document.createElement("h2");
    title.textContent = last.book || last.title;
    var meta = document.createElement("p");
    meta.className = "continue-meta";
    meta.textContent = (last.book ? last.title + " · " : "") + (last.percent ? last.percent + "% read" : "pick up where you left off");
    var link = document.createElement("a");
    link.href = last.href;
    link.className = "continue-link";
    link.textContent = "Open the page →";
    card.appendChild(book);
    card.appendChild(title);
    card.appendChild(meta);
    card.appendChild(link);
    host.insertAdjacentElement("afterend", card);
  } catch (error) {}
})();
