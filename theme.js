/* Paper is the default for the whole site. Lamp is the saved dark option; Atlas stays dark. */
(function () {
  "use strict";
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem("jollimo-theme"); } catch (error) { /* private mode */ }
  var theme = saved === "dark" || saved === "lamp" ? "dark" : "paper";
  root.setAttribute("data-theme", theme);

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
