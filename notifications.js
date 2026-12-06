/* Jollimo in-app notifications. Server-owned rows; this only reads and marks them read. */
(function () {
  "use strict";
  var root = document.documentElement;
  var panel = null;
  var button = null;
  var items = [];
  var wrapEl = null;

  function host() {
    return document.querySelector(".profile-tools")
      || document.querySelector(".console-hero .console-nav")
      || document.querySelector(".console-hero-side")
      || document.querySelector(".op-hero-side")
      || document.querySelector("header.top")
      || document.querySelector("header");
  }

  function badge(count) {
    if (!button) return;
    var existing = button.querySelector(".notif-count");
    if (existing) existing.remove();
    if (count > 0) {
      var span = document.createElement("span");
      span.className = "notif-count";
      span.textContent = count > 9 ? "9+" : String(count);
      button.appendChild(span);
    }
    button.setAttribute("aria-label", count ? "Notifications, " + count + " unread" : "Notifications");
  }

  function render() {
    if (!panel) return;
    panel.innerHTML = "";
    var head = document.createElement("div");
    head.className = "notif-head";
    head.textContent = "Notifications";
    panel.appendChild(head);
    if (!items.length) {
      var empty = document.createElement("p");
      empty.className = "notif-empty";
      empty.textContent = "Nothing new.";
      panel.appendChild(empty);
      return;
    }
    var list = document.createElement("ul");
    list.className = "notif-list";
    items.forEach(function (item) {
      var li = document.createElement("li");
      var link = document.createElement("a");
      link.className = "notif-item" + (item.read_at ? " read" : "");
      link.href = item.target_url;
      link.addEventListener("click", function () { markRead([item.id]); });
      var text = document.createElement("span");
      text.className = "notif-text";
      text.textContent = item.preview || item.kind || "Notification";
      var when = document.createElement("time");
      when.className = "notif-when";
      var date = new Date(item.created_at);
      when.textContent = Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      link.appendChild(text);
      link.appendChild(when);
      li.appendChild(link);
      list.appendChild(li);
    });
    panel.appendChild(list);
  }

  function markRead(ids) {
    if (!ids.length) return;
    var body = new URLSearchParams();
    body.set("ids", ids.join(","));
    fetch("/messages?notifications=1", { method: "POST", body: body, credentials: "same-origin" }).catch(function () {});
    items = items.map(function (item) {
      return ids.indexOf(item.id) === -1 ? item : Object.assign({}, item, { read_at: new Date().toISOString() });
    });
    badge(items.filter(function (item) { return !item.read_at; }).length);
    render();
  }

  function load() {
    return fetch("/messages?notifications=1", { credentials: "same-origin" })
      .then(function (response) {
        if (!response.ok) throw new Error("no session");
        return response.json();
      })
      .then(function (data) {
        items = data.items || [];
        badge(Number(data.unread) || 0);
        render();
        return true;
      })
      .catch(function () {
        if (wrapEl) wrapEl.remove();
        return false;
      });
  }

  function mount() {
    if (!document.body || document.querySelector(".notif-wrap")) return;
    var wrap = document.createElement("span");
    wrap.className = "notif-wrap";
    wrapEl = wrap;
    button = document.createElement("button");
    button.type = "button";
    button.className = "notif-bell";
    button.textContent = "Alerts";
    panel = document.createElement("div");
    panel.className = "notif-panel";
    panel.hidden = true;
    wrap.appendChild(button);
    wrap.appendChild(panel);
    var target = host();
    if (target) {
      wrap.className += " inline";
      target.insertBefore(wrap, target.querySelector(".theme-toggle"));
    } else {
      document.body.appendChild(wrap);
    }
    button.addEventListener("click", function (event) {
      event.stopPropagation();
      panel.hidden = !panel.hidden;
      if (!panel.hidden) {
        render();
        markRead(items.filter(function (item) { return !item.read_at; }).map(function (item) { return item.id; }));
      }
    });
    document.addEventListener("click", function (event) {
      if (!wrap.contains(event.target)) panel.hidden = true;
    });
    load();
    setInterval(function () {
      if (!document.hidden) load();
    }, 30000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
