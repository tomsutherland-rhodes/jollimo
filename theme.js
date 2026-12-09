/* Jollimo is dark-only. This keeps the document root dark and removes the old switch. */
(function () {
  "use strict";
  var root = document.documentElement;
  root.setAttribute("data-theme", "dark");
  try { localStorage.removeItem("jollimo-theme"); } catch (error) { /* private mode */ }
  document.querySelectorAll(".theme-toggle").forEach(function (button) { button.remove(); });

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
