/* Reading-set alert — a top-of-page notice, not a modal. */
(function () {
  "use strict";
  if (window.__jollimoHomeworkBroadcast) return;
  window.__jollimoHomeworkBroadcast = true;

  var DISMISSED = "jollimo-homework-dismissed";
  var dismissed = [];
  try { dismissed = JSON.parse(sessionStorage.getItem(DISMISSED) || "[]"); } catch (error) { dismissed = []; }
  if (!Array.isArray(dismissed)) dismissed = [];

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

  var remember = function (item) {
    var key = keyOf(item);
    if (dismissed.indexOf(key) === -1) dismissed.push(key);
    try { sessionStorage.setItem(DISMISSED, JSON.stringify(dismissed)); } catch (error) {}
  };

  var render = function (items) {
    if (document.querySelector(".reading-alert")) return;

    if (!document.getElementById("reading-alert-style")) {
      var style = document.createElement("style");
      style.id = "reading-alert-style";
      style.textContent = [
        ".reading-alert{position:relative;z-index:145;width:calc(100% - clamp(24px,4vw,80px));margin:12px auto 0;border:1px solid color-mix(in srgb,var(--brass,#9b6c2c) 42%,var(--rule-strong,rgba(40,30,20,.24)));border-left:4px solid var(--brass,#9b6c2c);border-radius:14px;background:radial-gradient(110% 150% at 100% 0,color-mix(in srgb,var(--brass-light,#d4ad68) 20%,transparent),transparent 48%),var(--paper-card,#fff7e8);box-shadow:0 16px 40px rgba(52,31,13,.13),0 2px 4px rgba(52,31,13,.06);color:var(--ink,#1b1710);font-family:var(--sans,'Segoe UI',Arial,sans-serif)}",
        ".reading-alert-inner{padding:13px 18px 15px}",
        ".reading-alert-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}",
        ".reading-alert-kicker{display:flex;align-items:center;gap:8px;margin:0;color:var(--brass,#9b6c2c);font:700 11px/1.4 var(--sans,'Segoe UI',Arial,sans-serif);letter-spacing:.17em;text-transform:uppercase}",
        ".reading-alert-mark{color:var(--brass,#9b6c2c);font-size:11px;line-height:1;transform:rotate(45deg)}",
        ".reading-alert-count{margin:4px 0 0;color:var(--muted,#81745e);font:italic 13px/1.35 var(--serif,Georgia,'Times New Roman',serif)}",
        ".reading-alert-dismiss{flex:0 0 auto;border:0;border-bottom:1px solid var(--rule-strong,rgba(40,30,20,.28));padding:2px 0 3px;background:transparent;color:var(--muted,#81745e);font:650 11px/1.2 var(--sans,'Segoe UI',Arial,sans-serif);letter-spacing:.07em;cursor:pointer}",
        ".reading-alert-dismiss:hover,.reading-alert-link:hover .reading-alert-title{color:var(--ink,#1b1710)}",
        ".reading-alert-items{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px;margin:12px 0 0;padding:0;list-style:none}",
        ".reading-alert-item{min-width:0;padding:11px 14px 12px;border:1px solid var(--rule,rgba(27,23,16,.14));border-radius:9px;background:color-mix(in srgb,var(--paper,#f4e5cf) 35%,transparent)}",
        ".reading-alert-link{display:block;min-width:0;color:inherit;text-decoration:none}",
        ".reading-alert-meta{display:block;margin:0 0 4px;color:var(--brass,#9b6c2c);font:650 11px/1.4 var(--sans,'Segoe UI',Arial,sans-serif);letter-spacing:.11em;text-transform:uppercase}",
        ".reading-alert-title{display:block;margin:0 0 3px;color:var(--ink,#1b1710);font:400 22px/1.08 var(--serif,Georgia,'Times New Roman',serif);letter-spacing:-.025em}",
        ".reading-alert-unit{display:flex;align-items:baseline;justify-content:space-between;gap:12px;color:var(--muted,#81745e);font-size:11px;line-height:1.4}",
        ".reading-alert-go{flex:0 0 auto;color:var(--brass,#9b6c2c);font-weight:650;letter-spacing:.07em;text-transform:uppercase}",
        ".reading-alert-note{margin:7px 0 0;color:var(--muted,#81745e);font:italic 13px/1.35 var(--serif,Georgia,'Times New Roman',serif)}",
        "@media(max-width:640px){.reading-alert{width:calc(100% - 24px);margin-top:8px}.reading-alert-inner{padding:12px 13px 13px}.reading-alert-title{font-size:20px}.reading-alert-items{grid-template-columns:1fr}}",
        "@media print{.reading-alert{display:none!important}}"
      ].join("");
      document.head.appendChild(style);
    }

    var alert = document.createElement("section");
    alert.className = "reading-alert";
    alert.setAttribute("aria-labelledby", "reading-alert-title");
    alert.innerHTML = '<div class="reading-alert-inner">' +
      '<div class="reading-alert-head">' +
        '<div>' +
          '<h2 id="reading-alert-title" class="reading-alert-kicker"><span class="reading-alert-mark" aria-hidden="true">✦</span>Reading set for you</h2>' +
          '<p class="reading-alert-count">' + items.length + (items.length === 1 ? " reading" : " readings") + ' from your club lead</p>' +
        '</div>' +
        '<button class="reading-alert-dismiss" type="button" aria-label="Dismiss reading alerts">Dismiss ×</button>' +
      '</div>' +
      '<ul class="reading-alert-items">' +
      items.map(function (item) {
        var due = dateLabel(item.due);
        var meta = escapeHtml(item.section || "") + (due ? " · due " + escapeHtml(due) : "");
        var unit = escapeHtml(item.unit || "") + (item.started ? " · in progress" : "");
        return '<li class="reading-alert-item">' +
          '<a class="reading-alert-link" href="' + escapeHtml(item.readerHref) + '" data-reading-key="' + escapeHtml(keyOf(item)) + '">' +
            '<span class="reading-alert-meta">' + meta + '</span>' +
            '<strong class="reading-alert-title">' + escapeHtml(item.bookTitle || item.book) + '</strong>' +
            '<span class="reading-alert-unit"><span>' + unit + '</span><span class="reading-alert-go">Open reading →</span></span>' +
          '</a>' +
          (item.note ? '<p class="reading-alert-note">' + escapeHtml(item.note) + '</p>' : '') +
        '</li>';
      }).join("") +
      '</ul>' +
      '</div>';
    document.body.prepend(alert);

    alert.querySelectorAll(".reading-alert-link").forEach(function (link) {
      link.addEventListener("click", function () {
        var item = items.find(function (entry) { return keyOf(entry) === link.getAttribute("data-reading-key"); });
        if (item) remember(item);
      });
    });
    alert.querySelector(".reading-alert-dismiss").addEventListener("click", function () {
      items.forEach(remember);
      alert.remove();
    });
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
