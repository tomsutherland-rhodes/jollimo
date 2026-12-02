/* Shelf view: spine-first files, tap a spine to bring its cover forward. */
(function () {
  "use strict";
  var root = document.documentElement;
  var buttons = Array.prototype.slice.call(document.querySelectorAll("[data-shelf-view]"));
  var KEY = "jollimo-shelf-view";

  function view() {
    return root.getAttribute("data-shelf-view") === "covers" ? "covers" : "spines";
  }

  function close(except) {
    document.querySelectorAll(".book.spine-open").forEach(function (book) {
      if (book === except) return;
      book.classList.remove("spine-open");
      book.removeAttribute("aria-expanded");
    });
  }

  function paint() {
    buttons.forEach(function (button) {
      button.setAttribute("aria-pressed", button.dataset.shelfView === view() ? "true" : "false");
    });
  }

  function set(next) {
    root.setAttribute("data-shelf-view", next === "covers" ? "covers" : "spines");
    try { localStorage.setItem(KEY, next); } catch (e) { /* private mode */ }
    close();
    paint();
  }

  document.addEventListener("click", function (event) {
    var toggle = event.target.closest("button[data-shelf-view]");
    if (toggle) {
      event.preventDefault();
      set(toggle.dataset.shelfView);
      return;
    }
    var book = event.target.closest(".shelf .book");
    if (!book) { close(); return; }
    if (view() !== "spines") return;
    if (!book.classList.contains("spine-open")) {
      event.preventDefault();
      close(book);
      book.classList.add("spine-open");
      book.setAttribute("aria-expanded", "true");
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") close();
  });

  close();
  paint();
})();
