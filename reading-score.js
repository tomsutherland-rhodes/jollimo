/* Shared weekly reading-score badge. Loaded by the new app and the legacy/server pages. */
(function () {
  "use strict";
  if (window.__jollimoReadingScore) return;
  window.__jollimoReadingScore = true;
  if (document.querySelector(".reading-score")) return;

  var mount = function (data) {
    var value = Math.max(0, Math.min(10, Number(data.rating))).toFixed(1);
    var link = document.createElement("a");
    link.className = "reading-score trend-" + (data.trend || "flat") + (data.readToday ? " read-today" : " no-read-today");
    link.href = "/leaderboard#weekly-evidence";
    link.title = "Weekly reading score " + value + " out of 10 · " + (data.activeDays7 || 0) + " of the last 7 days · " + (data.todayMinutes || 0) + " minutes today";
    if (data.breakdown) {
      link.title += " · reading " + Number(data.breakdown.reading || 0).toFixed(1) + " + notes " + Number(data.breakdown.notes || 0).toFixed(1) + " + peer " + Number(data.breakdown.peer || 0).toFixed(1) + " + claims " + Number(data.breakdown.claims || 0).toFixed(1);
    }
    link.setAttribute("aria-label", "Weekly reading score " + value + " out of 10. " + (data.readToday ? "Read today." : "No reading yet today.") + " Engagement trending " + (data.trend || "flat") + ".");

    var ring = document.createElement("span");
    ring.className = "score-ring";
    ring.style.setProperty("--score", value);
    var inner = document.createElement("span");
    inner.className = "score-inner";
    var scoreValue = document.createElement("span");
    scoreValue.className = "score-value";
    var strong = document.createElement("strong");
    strong.textContent = value;
    var den = document.createElement("small");
    den.textContent = "/10";
    scoreValue.append(strong, den);
    inner.append(scoreValue);
    ring.append(inner);

    var caption = document.createElement("span");
    caption.className = "score-caption";
    caption.textContent = data.readToday ? "today · " + (data.activeDays7 || 0) + "/7" : "not yet today";
    link.append(ring, caption);
    document.body.append(link);
  };

  fetch("/reading-score?offset=" + new Date().getTimezoneOffset(), { credentials: "same-origin" })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (data) {
      if (!data || data.rating === null || data.rating === undefined) return;
      if (!Number.isFinite(Number(data.rating))) return;
      mount(data);
    })
    .catch(function () {});
})();

/* Mention autocomplete rides the shared reader script so every student surface gets it. */
(function () {
  if (document.querySelector("script[data-jollimo-mentions]")) return;
  var script = document.createElement("script");
  script.src = "/mentions.js";
  script.defer = true;
  script.setAttribute("data-jollimo-mentions", "");
  document.head.appendChild(script);
})();
