/* Strict print preflight for server-rendered sheets (handouts, reports, cockpit). */
(function () {
  "use strict";
  if (typeof window.print !== "function") return;
  var originalPrint = window.print.bind(window);
  var bypass = false;
  var panel = null;

  function onPanelKey(event) {
    if (!panel) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closePanel();
      return;
    }
    if (event.key !== "Tab") return;
    var focusable = Array.prototype.slice.call(panel.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"));
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function closePanel() {
    document.removeEventListener("keydown", onPanelKey, true);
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
    var list = issues.map(function (issue) {
      return "<li>" + issue.replace(/[<>&]/g, function (c) { return { "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]; }) + "</li>";
    }).join("");
    panel.innerHTML = '<div class="print-check-box"><p class="k">pdf preflight</p><h2 id="print-check-title">This sheet is not complete.</h2><p>The print was stopped so nothing is silently missing.</p><ul>' + list + '</ul><div class="print-check-actions"><button type="button" class="act" data-print-anyway>Print anyway</button><button type="button" class="ghost" data-print-cancel>Cancel</button></div></div>';
    document.body.appendChild(panel);
    document.addEventListener("keydown", onPanelKey, true);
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
    var text = (document.querySelector("main") || document.body).innerText || "";
    if (!text.trim()) issues.push("No visible text is present.");
    if (text.indexOf("\uFFFD") !== -1) issues.push("Some characters could not be rendered by the available fonts.");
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
