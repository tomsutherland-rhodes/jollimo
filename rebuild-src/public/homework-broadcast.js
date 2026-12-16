/* Homework broadcast — appears on every student-facing screen until dismissed for this session. */
(function () {
  "use strict";
  if (window.__jollimoHomeworkBroadcast) return;
  window.__jollimoHomeworkBroadcast = true;

  var DISMISSED = "jollimo-homework-dismissed";
  var dismissed = [];
  try { dismissed = JSON.parse(sessionStorage.getItem(DISMISSED) || "[]"); } catch (error) { dismissed = []; }

  var keyOf = function (item) { return String(item.id) + ":" + String(item.due || ""); };
  var escapeHtml = function (value) {
    return String(value == null ? "" : value).replace(/[&<>"]/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[character];
    });
  };
  var dateLabel = function (value) {
    if (!value) return "";
    var date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T12:00:00" : value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  };

  var render = function (items) {
    if (!document.getElementById("homework-broadcast-style")) {
      var style = document.createElement("style");
      style.id = "homework-broadcast-style";
      style.textContent = [
        "body.homework-broadcast-open{overflow:hidden}",
        ".homework-broadcast{position:fixed;inset:0;z-index:300;display:grid;place-items:center;padding:20px;background:rgba(35,30,22,.42);backdrop-filter:blur(4px)}",
        ".homework-broadcast-card{width:min(540px,100%);max-height:calc(100vh - 40px);overflow:auto;padding:26px;border:1px solid rgba(35,32,25,.24);border-radius:2px;background:#fffdf8;color:#232019;box-shadow:0 30px 80px -34px rgba(35,26,18,.65);font-family:Georgia,'Times New Roman',serif}",
        ".homework-broadcast-kicker{margin:0 0 9px;color:#82541f;font-family:'Segoe UI',Arial,sans-serif;font-size:8px;font-weight:650;letter-spacing:.16em;text-transform:uppercase}",
        ".homework-broadcast-card h2{margin:0 0 9px;color:#232019;font-size:34px;font-weight:400;line-height:1;letter-spacing:-.035em}",
        ".homework-broadcast-lede{margin:0 0 18px;color:#6b6256;font-size:14px;line-height:1.5}",
        ".homework-broadcast-list{list-style:none;margin:0 0 18px;padding:0;display:grid;gap:0}",
        ".homework-broadcast-list li{padding:14px 0;border-top:1px solid rgba(35,32,25,.14)}",
        ".homework-broadcast-section{margin:0 0 5px;color:#82541f;font-family:'Segoe UI',Arial,sans-serif;font-size:8px;letter-spacing:.1em;text-transform:uppercase}",
        ".homework-broadcast-link{display:block;color:#232019;text-decoration:none}",
        ".homework-broadcast-link strong{display:block;font-size:20px;font-weight:400;line-height:1.15}",
        ".homework-broadcast-link span{display:block;margin-top:3px;color:#6b6256;font-family:'Segoe UI',Arial,sans-serif;font-size:9px}",
        ".homework-broadcast-link em{display:inline-block;margin-top:8px;color:#82541f;font-family:'Segoe UI',Arial,sans-serif;font-size:8px;font-style:normal;letter-spacing:.08em;text-transform:uppercase}",
        ".homework-broadcast-note{margin:8px 0 0;color:#6b6256;font-size:12px;font-style:italic;line-height:1.4}",
        ".homework-broadcast-close{width:100%;padding:12px 14px;border:0;border-radius:0;background:#232019;color:#f3ede1;font-family:'Segoe UI',Arial,sans-serif;font-size:9px;font-weight:650;letter-spacing:.12em;text-transform:uppercase;cursor:pointer}",
        ".homework-broadcast-close:hover{background:#5b3a6e}",
        "@media(max-width:520px){.homework-broadcast{padding:12px}.homework-broadcast-card{padding:21px 18px}.homework-broadcast-card h2{font-size:29px}}"
      ].join("");
      document.head.appendChild(style);
    }
    var overlay = document.createElement("div");
    overlay.className = "homework-broadcast";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "homework-broadcast-title");
    overlay.innerHTML = '<div class="homework-broadcast-card">' +
      '<p class="homework-broadcast-kicker">Reading set for you</p>' +
      '<h2 id="homework-broadcast-title">Set for you.</h2>' +
      '<p class="homework-broadcast-lede">This is the reading your club lead has asked for. Open it here; your place and notes are waiting.</p>' +
      '<ul class="homework-broadcast-list">' +
      items.map(function (item) {
        var due = dateLabel(item.due);
        return '<li>' +
          '<p class="homework-broadcast-section">' + escapeHtml(item.section || "") + (due ? " · due " + escapeHtml(due) : "") + "</p>" +
          '<a class="homework-broadcast-link" href="' + escapeHtml(item.readerHref) + '">' +
          '<strong>' + escapeHtml(item.bookTitle || item.book) + "</strong>" +
          "<span>" + escapeHtml(item.unit) + (item.started ? " · in progress" : "") + "</span>" +
          '<em>Open reading →</em></a>' +
          (item.note ? '<p class="homework-broadcast-note">' + escapeHtml(item.note) + "</p>" : "") +
          "</li>";
      }).join("") +
      "</ul>" +
      '<button class="homework-broadcast-close" type="button">Got it</button>' +
      "</div>";
    document.body.appendChild(overlay);
    document.body.classList.add("homework-broadcast-open");

    var close = function () {
      overlay.remove();
      document.body.classList.remove("homework-broadcast-open");
      for (var i = 0; i < items.length; i += 1) {
        if (dismissed.indexOf(keyOf(items[i])) === -1) dismissed.push(keyOf(items[i]));
      }
      try { sessionStorage.setItem(DISMISSED, JSON.stringify(dismissed)); } catch (error) {}
    };
    overlay.querySelector(".homework-broadcast-close").addEventListener("click", close);
    overlay.addEventListener("keydown", function (event) { if (event.key === "Escape") close(); });
    setTimeout(function () { var button = overlay.querySelector(".homework-broadcast-close"); if (button) button.focus(); }, 20);
  };

  var assignmentsRequest = window.__jollimoReaderData
    ? window.__jollimoReaderData.then(function (boot) {
        if (boot && Array.isArray(boot.homework)) return { assignments: boot.homework };
        return fetch("/homework-broadcast", { credentials: "same-origin" }).then(function (response) { return response.ok ? response.json() : null; });
      })
    : fetch("/homework-broadcast", { credentials: "same-origin" }).then(function (response) { return response.ok ? response.json() : null; });
  assignmentsRequest
    .then(function (data) {
      if (!data || !Array.isArray(data.assignments)) return;
      var pending = data.assignments.filter(function (item) { return dismissed.indexOf(keyOf(item)) === -1; });
      if (!pending.length) return;
      render(pending);
    })
    .catch(function () {});
})();
