/* Jollimo theme switch. The head script sets data-theme before paint; this only mounts and remembers. */
(function () {
  "use strict";
  var KEY = "jollimo-theme";
  var root = document.documentElement;

  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function current() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }
  function paint() {
    var button = document.querySelector(".theme-toggle");
    if (!button) return;
    var dark = current() === "dark";
    button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    button.setAttribute("aria-pressed", dark ? "true" : "false");
    button.innerHTML = '<span class="theme-icon" aria-hidden="true">' + (dark ? "☀" : "☾") + "</span>" + (dark ? "Light" : "Dark");
  }
  function setTheme(theme, persist) {
    root.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
    if (persist) {
      try { localStorage.setItem(KEY, theme); } catch (e) { /* private mode */ }
    }
    paint();
  }
  function mount() {
    if (document.querySelector(".theme-toggle") || !document.body) return;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "theme-toggle";
    var host = document.querySelector(".profile-tools")
      || document.querySelector(".console-hero .console-nav")
      || document.querySelector(".console-hero-side")
      || document.querySelector(".op-hero-side")
      || document.querySelector("header.top")
      || document.querySelector("header");
    if (host) {
      button.className += " inline";
      host.appendChild(button);
    } else {
      document.body.appendChild(button);
    }
    paint();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  document.addEventListener("click", function (event) {
    var button = event.target.closest && event.target.closest(".theme-toggle");
    if (!button) return;
    setTheme(current() === "dark" ? "light" : "dark", true);
  });

  /* Dark is the default; system preference must not override it. */
  if (false && window.matchMedia) {
    var media = window.matchMedia("(prefers-color-scheme: dark)");
    if (media.addEventListener) {
      media.addEventListener("change", function (event) {
        if (!stored()) setTheme(event.matches ? "dark" : "light", false);
      });
    }
  }

  window.addEventListener("storage", function (event) {
    if (event.key === KEY && event.newValue) setTheme(event.newValue, false);
  });

  if (!document.querySelector("script[data-jollimo-homework]")) {
    var homework = document.createElement("script");
    homework.src = "/homework-broadcast.js";
    homework.defer = true;
    homework.setAttribute("data-jollimo-homework", "");
    document.head.appendChild(homework);
  }

  if (!document.querySelector("script[data-jollimo-score]")) {
    var score = document.createElement("script");
    score.src = "/reading-score.js";
    score.defer = true;
    score.setAttribute("data-jollimo-score", "");
    document.head.appendChild(score);
  }
})();
