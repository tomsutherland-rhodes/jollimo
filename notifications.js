/* Jollimo in-app notifications. Server-owned rows; this only reads and marks them read. */
(function () {
  "use strict";
  var panel = null;
  var button = null;
  var items = [];
  var wrapEl = null;

  function host() {
    return document.querySelector(".profile-tools")
      || document.querySelector(".home-account")
      || document.querySelector(".console-masthead-tools")
      || document.querySelector(".console-hero .console-nav")
  || document.querySelector(".console-hero-side")
  || document.querySelector(".op-hero-side")
  || document.querySelector(".review-top-tools")
  || document.querySelector(".room-head-state")
      || document.querySelector("header.top")
      || document.querySelector("header");
  }

  function style() {
    if (document.getElementById("jollimo-notif-style")) return;
    var css = document.createElement("style");
    css.id = "jollimo-notif-style";
    css.textContent = `
      .notif-wrap { position:relative; display:inline-flex; align-items:center; margin-left:6px; }
      .notif-bell { position:relative; border:1px solid rgba(35,32,25,.25); background:#fbf7ee; color:#232019; border-radius:0; padding:6px 10px; font:650 11px/1.3 "Segoe UI",system-ui,sans-serif; letter-spacing:.11em; text-transform:uppercase; cursor:pointer; }
      .notif-bell:hover { border-color:#232019; }
      .notif-count { display:inline-grid; place-items:center; min-width:15px; height:15px; margin-left:5px; padding:0 3px; border-radius:99px; background:#82541f; color:#fffdf8; font:650 11px/1 "Segoe UI",system-ui,sans-serif; letter-spacing:0; }
      .notif-panel { position:absolute; right:0; top:calc(100% + 9px); z-index:1000; width:360px; max-width:calc(100vw - 24px); max-height:min(72vh,520px); overflow:auto; border:1px solid rgba(35,32,25,.22) !important; border-radius:2px; background:#fffdf8 !important; color:#232019 !important; box-shadow:0 22px 52px -26px rgba(40,28,18,.55); text-align:left; text-transform:none; letter-spacing:normal; }
      .notif-panel::before { content:""; position:absolute; top:-5px; right:17px; width:8px; height:8px; background:#fffdf8; border-left:1px solid rgba(35,32,25,.22); border-top:1px solid rgba(35,32,25,.22); transform:rotate(45deg); }
      .notif-head { position:sticky; top:0; z-index:2; display:flex; align-items:center; justify-content:space-between; gap:14px; padding:12px 14px 10px; background:#fffdf8 !important; border-bottom:1px solid rgba(35,32,25,.14); }
      .notif-head-left { display:flex; align-items:baseline; gap:8px; }
      .notif-title { color:#232019; font:650 11px/1.3 "Segoe UI",system-ui,sans-serif; letter-spacing:.15em; text-transform:uppercase; }
      .notif-sub { color:#8f8373; font:11px/1.3 "Segoe UI",system-ui,sans-serif; }
      .notif-actions { display:flex; align-items:center; gap:9px; }
      .notif-markall { border:0; background:none; color:#5b3a6e; padding:0; font:650 11px/1.3 "Segoe UI",system-ui,sans-serif; letter-spacing:.08em; text-transform:uppercase; cursor:pointer; }
      .notif-markall:hover { color:#232019; }
      .notif-close { border:0; background:none; color:#8f8373; padding:0 1px; font:18px/1 Georgia,serif; cursor:pointer; }
      .notif-close:hover { color:#232019; }
      .notif-group { padding:0; }
      .notif-group-title { margin:0; padding:9px 14px 3px; color:#82541f; font:650 11px/1.3 "Segoe UI",system-ui,sans-serif; letter-spacing:.16em; text-transform:uppercase; }
      .notif-list { list-style:none; margin:0; padding:0; }
      .notif-item { display:grid; grid-template-columns:6px minmax(0,1fr); gap:9px; padding:9px 14px 10px; border-top:1px solid rgba(35,32,25,.09) !important; color:#232019 !important; text-decoration:none; }
      .notif-item:hover { background:#f6f0e5; }
      .notif-item.read { opacity:1; }
      .notif-dot { width:5px; height:5px; margin-top:7px; border-radius:50%; background:#82541f; }
      .notif-item.read .notif-dot { background:transparent; }
      .notif-text { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; color:#232019 !important; font:13px/1.42 "Segoe UI",system-ui,sans-serif; }
      .notif-item.read .notif-text { color:#6b6256 !important; }
      .notif-meta { display:flex; gap:5px; margin:3px 0 0; color:#8f8373; font:11px/1.4 "Segoe UI",system-ui,sans-serif; }
      .notif-meta .notif-count-pill { color:#82541f; }
      .notif-empty { margin:0; padding:18px 14px 22px; color:#6b6256; font:14px/1.5 Georgia,serif; }
      .notif-foot { padding:9px 14px 11px; border-top:1px solid rgba(35,32,25,.14); color:#8f8373; font:11px/1.4 "Segoe UI",system-ui,sans-serif; }
      @media (max-width:640px) {
        .notif-panel { position:fixed; left:12px; right:12px; top:64px; width:auto; max-width:none; max-height:68vh; }
        .notif-panel::before { display:none; }
      }
    `;
    document.head.appendChild(css);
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
    button.setAttribute("aria-label", count ? "Alerts, " + count + " unread" : "Alerts");
  }

  function timestamp(value) {
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    var now = new Date();
    var sameDay = date.toDateString() === now.toDateString();
    var yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (sameDay) return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    if (date.toDateString() === yesterday.toDateString()) return "Yesterday, " + date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    if (date.getFullYear() === now.getFullYear()) return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  function dateGroup(value) {
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Earlier";
    var now = new Date();
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    var diff = Math.round((start - day) / 86400000);
    if (diff <= 0) return "Today";
    if (diff === 1) return "Yesterday";
    if (diff < 7) return "This week";
    return "Earlier";
  }

  function grouped() {
    var map = new Map();
    items.slice().sort(function (a, b) { return String(b.created_at || "").localeCompare(String(a.created_at || "")); }).forEach(function (item) {
      var key = [item.kind || "", item.target_url || "", item.preview || ""].join("|");
      if (!map.has(key)) {
        map.set(key, Object.assign({}, item, { ids: [item.id], count: 1, unread: !item.read_at }));
      } else {
        var current = map.get(key);
        current.ids.push(item.id);
        current.count += 1;
        current.unread = current.unread || !item.read_at;
        if (String(item.created_at || "") > String(current.created_at || "")) current.created_at = item.created_at;
      }
    });
    return Array.from(map.values());
  }

  function render() {
    if (!panel) return;
    panel.innerHTML = "";
    var unread = items.filter(function (item) { return !item.read_at; }).length;
    var head = document.createElement("div");
    head.className = "notif-head";
    var left = document.createElement("div");
    left.className = "notif-head-left";
    var title = document.createElement("span");
    title.className = "notif-title";
    title.textContent = "Alerts";
    var sub = document.createElement("span");
    sub.className = "notif-sub";
    sub.textContent = unread ? unread + " new" : "Up to date";
    left.append(title, sub);
    var actions = document.createElement("div");
    actions.className = "notif-actions";
    if (unread) {
      var markAll = document.createElement("button");
      markAll.type = "button";
      markAll.className = "notif-markall";
      markAll.textContent = "Mark all read";
      markAll.addEventListener("click", function () {
        markRead(items.filter(function (item) { return !item.read_at; }).map(function (item) { return item.id; }));
      });
      actions.appendChild(markAll);
    }
    var pushBtn = document.createElement("button");
    pushBtn.type = "button";
    pushBtn.className = "notif-markall";
    pushBtn.textContent = "Device alerts";
    pushBtn.addEventListener("click", function () { togglePush(pushBtn); });
    actions.appendChild(pushBtn);
    refreshPushButton(pushBtn);
    var close = document.createElement("button");
    close.type = "button";
    close.className = "notif-close";
    close.setAttribute("aria-label", "Close alerts");
    close.textContent = "×";
    close.addEventListener("click", function () { panel.hidden = true; if (button) button.setAttribute("aria-expanded", "false"); });
    actions.appendChild(close);
    head.append(left, actions);
    panel.appendChild(head);

    if (!items.length) {
      var empty = document.createElement("p");
      empty.className = "notif-empty";
      empty.textContent = "Nothing new. Reading, notes and replies will appear here.";
      panel.appendChild(empty);
      placePanel();
      return;
    }

    var groups = new Map();
    grouped().forEach(function (item) {
      var key = dateGroup(item.created_at);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    });
    groups.forEach(function (rows, label) {
      var section = document.createElement("section");
      section.className = "notif-group";
      var heading = document.createElement("h3");
      heading.className = "notif-group-title";
      heading.textContent = label;
      section.appendChild(heading);
      var list = document.createElement("ul");
      list.className = "notif-list";
      rows.forEach(function (item) {
        var li = document.createElement("li");
        var link = document.createElement("a");
        link.className = "notif-item" + (item.unread ? "" : " read");
        link.href = item.target_url || "#";
        link.title = item.preview || "";
        link.addEventListener("click", function () { markRead(item.ids); });
        var dot = document.createElement("span");
        dot.className = "notif-dot";
        dot.setAttribute("aria-hidden", "true");
        var copy = document.createElement("span");
        var text = document.createElement("span");
        text.className = "notif-text";
        text.textContent = item.preview || item.kind || "Notification";
        var meta = document.createElement("span");
        meta.className = "notif-meta";
        var when = document.createElement("time");
        when.dateTime = item.created_at || "";
        when.textContent = timestamp(item.created_at);
        meta.appendChild(when);
        if (item.count > 1) {
          var count = document.createElement("span");
          count.className = "notif-count-pill";
          count.textContent = "· " + item.count + "×";
          meta.appendChild(count);
        }
        copy.append(text, meta);
        link.append(dot, copy);
        li.appendChild(link);
        list.appendChild(li);
      });
      section.appendChild(list);
      panel.appendChild(section);
    });
    var foot = document.createElement("div");
    foot.className = "notif-foot";
    foot.textContent = "Alerts are about reading, replies and the class glossary. No streaks.";
    panel.appendChild(foot);
    placePanel();
  }

  // Keep the dropdown inside the viewport even when its host sits at the left
  // edge of a page (for example a plain content header rather than a toolbar).
  function placePanel() {
    if (!panel || panel.hidden) return;
    panel.style.left = "";
    panel.style.right = "";
    if (window.innerWidth <= 640) return;
    var wrapRect = wrapEl && wrapEl.getBoundingClientRect ? wrapEl.getBoundingClientRect() : null;
    if (!wrapRect) return;
    var width = panel.offsetWidth || 360;
    var margin = 12;
    var overflowLeft = wrapRect.right - width < margin;
    var overflowRight = wrapRect.left + width > window.innerWidth - margin;
    if (overflowLeft && !overflowRight) {
      panel.style.right = "auto";
      panel.style.left = "0";
    } else if (overflowRight && !overflowLeft) {
      panel.style.left = "auto";
      panel.style.right = "0";
    }
  }

  function markRead(ids) {
    if (!ids.length) return;
    var body = new URLSearchParams();
    body.set("ids", ids.join(","));
    fetch("/messages?notifications=1", { method: "POST", body: body, credentials: "same-origin", keepalive: true }).catch(function () {});
    items = items.map(function (item) {
      return ids.indexOf(item.id) === -1 ? item : Object.assign({}, item, { read_at: new Date().toISOString() });
    });
    badge(items.filter(function (item) { return !item.read_at; }).length);
    render();
  }

  function pushSupported() {
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  }

  function urlBase64ToUint8Array(base64String) {
    var padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    var raw = atob(base64);
    var output = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
    return output;
  }

  async function disablePush(btn, sub) {
    btn.disabled = true;
    btn.textContent = "Turning off…";
    try {
      var body = new URLSearchParams();
      body.set("endpoint", sub.endpoint);
      await fetch("/push-unsubscribe", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: body,
      }).catch(function () {});
      await sub.unsubscribe();
      btn.disabled = false;
      btn.textContent = "Device alerts";
    } catch (error) {
      btn.disabled = false;
      btn.textContent = "Could not turn off alerts";
    }
  }

  async function togglePush(btn) {
    if (btn.dataset.busy === "1") return;
    if (!pushSupported()) {
      btn.textContent = "Device alerts not supported";
      return;
    }
    if (Notification.permission === "denied") {
      btn.textContent = "Device alerts blocked";
      return;
    }
    btn.dataset.busy = "1";
    try {
      var reg = await navigator.serviceWorker.getRegistration("/sw.js");
      var sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await disablePush(btn, sub);
        return;
      }
      await enablePush(btn);
    } catch (error) {
      btn.disabled = false;
      btn.textContent = "Could not change alerts";
    } finally {
      btn.dataset.busy = "0";
    }
  }

  function refreshPushButton(btn) {
    if (btn.dataset.busy === "1") return;
    if (!pushSupported()) {
      btn.textContent = "Device alerts not supported";
      btn.disabled = true;
      return;
    }
    if (Notification.permission === "denied") {
      btn.textContent = "Device alerts blocked";
      return;
    }
    Promise.all([
      fetch("/push-key", { credentials: "same-origin" }).then(function (r) { return r.json(); }),
      navigator.serviceWorker.getRegistration("/sw.js").then(function (reg) {
        return reg && reg.pushManager ? reg.pushManager.getSubscription() : null;
      }),
    ]).then(function (out) {
      var cfg = out[0], sub = out[1];
      if (!cfg || !cfg.enabled) {
        btn.textContent = "Device alerts off for now";
        btn.disabled = true;
        return;
      }
      btn.textContent = sub && Notification.permission === "granted" ? "Device alerts on" : "Device alerts";
    }).catch(function () {});
  }

  async function enablePush(btn) {
    if (!pushSupported()) {
      btn.textContent = "Device alerts not supported";
      return;
    }
    if (Notification.permission === "denied") {
      btn.textContent = "Device alerts blocked";
      return;
    }
    btn.disabled = true;
    btn.textContent = "Turning on…";
    try {
      if (Notification.permission !== "granted") {
        var permission = await Notification.requestPermission();
        if (permission !== "granted") {
          btn.disabled = false;
          btn.textContent = "Device alerts off";
          return;
        }
      }
      var cfg = await fetch("/push-key", { credentials: "same-origin" }).then(function (r) { return r.json(); });
      if (!cfg || !cfg.enabled || !cfg.publicKey) {
        btn.disabled = false;
        btn.textContent = "Device alerts off for now";
        return;
      }
      var reg = (await navigator.serviceWorker.getRegistration("/sw.js")) || (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      var sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(cfg.publicKey) });
      }
      var json = sub.toJSON ? sub.toJSON() : { endpoint: sub.endpoint };
      var keys = json.keys || {};
      var body = new URLSearchParams();
      body.set("endpoint", json.endpoint || sub.endpoint || "");
      body.set("p256dh", keys.p256dh || "");
      body.set("auth", keys.auth || "");
      var saved = await fetch("/push-subscribe", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: body,
      }).then(function (r) { return r.json(); });
      if (!saved || !saved.ok) throw new Error("save failed");
      btn.disabled = false;
      btn.textContent = "Device alerts on";
    } catch (error) {
      btn.disabled = false;
      btn.textContent = "Could not turn on alerts";
    }
  }

  function load() {
    return fetch("/messages?notifications=1", { credentials: "same-origin" })
      .then(function (response) {
        if (!response.ok) throw new Error("no session");
        return response.json();
      })
      .then(function (data) {
        items = data.items || [];
        badge(items.filter(function (item) { return !item.read_at; }).length);
        if (panel && !panel.hidden) render();
        return true;
      })
      .catch(function () {
        if (wrapEl) wrapEl.remove();
        return false;
      });
  }

  function mount() {
    if (!document.body || document.querySelector(".notif-wrap")) return;
    style();
    var wrap = document.createElement("span");
    wrap.className = "notif-wrap";
    wrapEl = wrap;
    button = document.createElement("button");
    button.type = "button";
    button.className = "notif-bell";
    button.textContent = "Alerts";
    button.setAttribute("aria-expanded", "false");
    panel = document.createElement("div");
    panel.className = "notif-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Alerts");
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
      button.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
      if (!panel.hidden) render();
    });
    document.addEventListener("click", function (event) {
      if (!wrap.contains(event.target)) {
        panel.hidden = true;
        button.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !panel.hidden) {
        panel.hidden = true;
        button.setAttribute("aria-expanded", "false");
        button.focus();
      }
    });
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(function () {});
    window.addEventListener("resize", placePanel);
    load();
    setInterval(function () { if (!document.hidden) load(); }, 30000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
