/* Class-aware @mention autocomplete for reader notes, replies and chat. */
(function () {
  "use strict";
  if (window.__jollimoMentions) return;
  window.__jollimoMentions = true;

  var names = null;
  var loading = false;
  var menu = null;
  var target = null;
  var triggerStart = -1;
  var active = -1;
  var filtered = [];

  function addStyles() {
    if (document.getElementById("jollimo-mention-style")) return;
    var style = document.createElement("style");
    style.id = "jollimo-mention-style";
    style.textContent = [
      ".mention-menu{position:fixed;z-index:240;width:min(280px,calc(100vw - 24px));max-height:230px;overflow:auto;padding:5px;border:1px solid var(--rule,rgba(20,18,14,.2));border-radius:8px;background:var(--paper-card,#fffdf8);box-shadow:0 16px 34px -18px rgba(0,0,0,.45);font-family:var(--sans,ui-sans-serif,system-ui,sans-serif)}",
      ".mention-menu[hidden]{display:none}",
      ".mention-option{display:block;width:100%;padding:8px 10px;border:0;border-radius:5px;background:transparent;color:var(--ink,#14120e);font:inherit;font-size:13px;text-align:left;cursor:pointer}",
      ".mention-option:hover,.mention-option.active{background:color-mix(in srgb,var(--plum,#6f4390) 12%,transparent);color:var(--plum,#6f4390)}",
      "html[data-theme=dark] .mention-menu{background:#211c15;border-color:#4a4133}",
      "html[data-theme=dark] .mention-option{color:#ebe2d2}",
      "html[data-theme=dark] .mention-option:hover,html[data-theme=dark] .mention-option.active{background:#2a1d35;color:#d9b8eb}"
    ].join("");
    document.head.appendChild(style);
  }

  function ensureMenu() {
    if (!menu) {
      addStyles();
      menu = document.createElement("div");
      menu.className = "mention-menu";
      menu.setAttribute("role", "listbox");
      menu.setAttribute("aria-label", "Classmates");
      menu.hidden = true;
    }
    const host = (target && target.closest("dialog[open]")) || document.body;
    if (menu.parentNode !== host) host.appendChild(menu);
    return menu;
  }

  function loadNames() {
    if (names || loading) return;
    loading = true;
    fetch("/mention-names", { credentials: "same-origin" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) { names = (data && data.names) || []; })
      .catch(function () { names = []; })
      .finally(function () {
        loading = false;
        if (target) refresh();
      });
  }

  function eligible(element) {
    if (!element || element.disabled || element.readOnly) return false;
    if (element.tagName === "TEXTAREA") return true;
    if (element.tagName !== "INPUT") return false;
    if (!["text", ""].includes(element.type)) return false;
    if (["penName", "code", "password", "search"].includes(element.name) || ["penName", "code", "password"].includes(element.id)) return false;
    return !element.closest("[data-no-mentions]");
  }

  function triggerFor(element) {
    var caret = element.selectionStart;
    if (caret === null || caret === undefined) return null;
    var before = element.value.slice(0, caret);
    var match = before.match(/(^|[\s([{])@([\p{L}\p{N}'’ -]{0,32})$/u);
    if (!match) return null;
    return { start: caret - match[2].length - 1, query: match[2] };
  }

  function close() {
    if (menu) menu.hidden = true;
    target = null;
    triggerStart = -1;
    active = -1;
    filtered = [];
  }

  function place() {
    if (!menu || !target) return;
    var rect = target.getBoundingClientRect();
    var top = rect.bottom + 6;
    if (top + 230 > window.innerHeight) top = Math.max(8, rect.top - 236);
    menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 10)) + "px";
    menu.style.top = top + "px";
  }

  function paint() {
    if (!menu || !target) return;
    menu.replaceChildren();
    filtered.forEach(function (name, index) {
      var option = document.createElement("button");
      option.type = "button";
      option.className = "mention-option" + (index === active ? " active" : "");
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", index === active ? "true" : "false");
      option.textContent = "@" + name;
      option.addEventListener("mousedown", function (event) { event.preventDefault(); choose(name); });
      menu.appendChild(option);
    });
    menu.hidden = !filtered.length;
    if (!menu.hidden) place();
  }

  function refresh() {
    if (!eligible(target)) { close(); return; }
    var trigger = triggerFor(target);
    if (!trigger) { close(); return; }
    if (!names) { loadNames(); return; }
    var query = trigger.query.toLowerCase().trim();
    filtered = names.filter(function (name) {
      return !query || name.toLowerCase().startsWith(query) || name.toLowerCase().includes(" " + query);
    }).slice(0, 12);
    if (!filtered.length) { close(); return; }
    triggerStart = trigger.start;
    if (active >= filtered.length) active = -1;
    ensureMenu();
    paint();
  }

  function choose(name) {
    if (!target || triggerStart < 0) return;
    var element = target;
    var end = element.selectionStart;
    var before = element.value.slice(0, triggerStart);
    var after = element.value.slice(end);
    element.value = before + "@" + name + " " + after;
    var caret = (before + "@" + name + " ").length;
    element.setSelectionRange(caret, caret);
    element.focus();
    close();
  }

  document.addEventListener("focusin", function (event) {
    if (!eligible(event.target)) return;
    target = event.target;
    loadNames();
    refresh();
  });

  document.addEventListener("input", function (event) {
    if (!eligible(event.target)) return;
    target = event.target;
    loadNames();
    refresh();
  });

  document.addEventListener("keydown", function (event) {
    if (!menu || menu.hidden || !target) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      active = filtered.length ? (active + 1) % filtered.length : -1;
      paint();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      active = filtered.length ? (active - 1 + filtered.length) % filtered.length : -1;
      paint();
    } else if (event.key === "Enter" || event.key === "Tab") {
      if (active >= 0 && filtered[active]) {
        event.preventDefault();
        choose(filtered[active]);
      }
    } else if (event.key === "Escape") {
      close();
    }
  });

  document.addEventListener("mousedown", function (event) {
    if (menu && !menu.hidden && !menu.contains(event.target) && event.target !== target) close();
  });

  window.addEventListener("scroll", function () { if (menu && !menu.hidden) place(); }, true);
  window.addEventListener("resize", function () { if (menu && !menu.hidden) place(); });

  loadNames();
})();
