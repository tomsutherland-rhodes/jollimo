/* Jollimo engaged-time clock. One implementation for both reader surfaces.
   It records only when the page is visible, focused and recently touched. No
   keystrokes, pointer positions or text leave this module; only timestamps. */
(function (root) {
  "use strict";

  var HEARTBEAT_INTERVAL_MS = 5000;
  var IDLE_WINDOW_MS = 120000;
  var MAX_CREDIT_MS = 8000;
  var NAV_KEYS = { PageDown: 1, PageUp: 1, ArrowDown: 1, ArrowUp: 1, ArrowLeft: 1, ArrowRight: 1, Home: 1, End: 1, " ": 1, Spacebar: 1 };

  function createClock(options) {
    var opts = options || {};
    var now = opts.now || function () { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); };
    var idleWindowMs = Number(opts.idleWindowMs) > 0 ? Number(opts.idleWindowMs) : IDLE_WINDOW_MS;
    var visible = opts.visible !== false;
    var focused = opts.focused !== false;
    var lastActivityAt = now();
    var eligibleStart = visible && focused ? lastActivityAt : null;
    var pendingMs = 0;
    var idleNotified = false;

    function settle(t) {
      if (eligibleStart !== null) {
        var end = Math.min(t, lastActivityAt + idleWindowMs);
        if (end > eligibleStart) pendingMs += end - eligibleStart;
        eligibleStart = null;
      }
      if (visible && focused && t < lastActivityAt + idleWindowMs) eligibleStart = t;
    }

    function isIdle(t) {
      return visible && focused && t >= lastActivityAt + idleWindowMs;
    }

    function activity(t) {
      if (t === undefined) t = now();
      settle(t);
      lastActivityAt = Math.max(lastActivityAt, t);
      idleNotified = false;
      if (visible && focused && eligibleStart === null) eligibleStart = lastActivityAt;
    }

    function take(t) {
      if (t === undefined) t = now();
      settle(t);
      var activeMs = pendingMs;
      pendingMs = 0;
      var idle = isIdle(t);
      var idleDue = idle && !idleNotified;
      idleNotified = idle;
      return {
        activeMs: activeMs,
        activeSeconds: activeMs / 1000,
        activityAgeMs: Math.max(0, t - lastActivityAt),
        idle: idle,
        idleDue: idleDue
      };
    }

    function setVisible(next, t) {
      if (t === undefined) t = now();
      settle(t);
      visible = Boolean(next);
      if (!visible) eligibleStart = null;
      else if (focused && t < lastActivityAt + idleWindowMs) eligibleStart = t;
      idleNotified = false;
    }

    function setFocused(next, t) {
      if (t === undefined) t = now();
      settle(t);
      focused = Boolean(next);
      if (!focused) eligibleStart = null;
      else if (visible && t < lastActivityAt + idleWindowMs) eligibleStart = t;
      idleNotified = false;
    }

    return {
      activity: activity,
      take: take,
      setVisible: setVisible,
      setFocused: setFocused,
      idleWindowMs: idleWindowMs
    };
  }

  function startReader(options) {
    var opts = options || {};
    var doc = opts.document || document;
    var win = opts.window || window;
    var perf = opts.performance || win.performance;
    var surface = opts.surface || doc;
    var clock = createClock({
      now: function () { return perf.now(); },
      idleWindowMs: opts.idleWindowMs,
      visible: doc.visibilityState === "visible",
      focused: typeof doc.hasFocus === "function" ? doc.hasFocus() : true
    });
    var prompt = null;

    function hidePrompt() {
      if (prompt) { prompt.hidden = true; prompt.style.display = "none"; }
    }
    function showPrompt() {
      if (!prompt) {
        prompt = doc.createElement("button");
        prompt.type = "button";
        prompt.className = "still-reading";
        prompt.textContent = "Still reading? Keep counting";
        prompt.setAttribute("aria-label", "Still reading? Activate to keep counting reading time.");
        prompt.style.cssText = "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:300;min-height:44px;padding:10px 18px;border:0;border-radius:999px;background:var(--ink,#232019);color:var(--paper,#f3ede1);font:650 13px/1.2 var(--sans,ui-sans-serif,system-ui,sans-serif);box-shadow:0 10px 30px rgba(0,0,0,.3);cursor:pointer";
        prompt.addEventListener("click", function () { clock.activity(); hidePrompt(); if (typeof opts.onResume === "function") opts.onResume(); });
        doc.body.appendChild(prompt);
      }
      prompt.hidden = false;
      prompt.style.display = "inline-flex";
      prompt.style.alignItems = "center";
      prompt.style.justifyContent = "center";
    }

    function activity() { clock.activity(); hidePrompt(); }
    function onScroll() { activity(); }
    function onPointer(event) { if (surface === doc || surface.contains(event.target)) activity(); }
    function onSelection() {
      var sel = doc.getSelection && doc.getSelection();
      if (!sel || sel.isCollapsed) return;
      var target = sel.anchorNode;
      if (target && surface !== doc && !surface.contains(target.nodeType === 3 ? target.parentNode : target)) return;
      activity();
    }
    function onKey(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (!NAV_KEYS[event.key]) return;
      var t = event.target;
      var tag = t && t.tagName ? t.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea" || tag === "select" || (t && t.isContentEditable)) return;
      activity();
    }
    function onVisibility() {
      if (doc.visibilityState === "hidden") { clock.setVisible(false); if (typeof opts.onInterrupt === "function") opts.onInterrupt(); }
      else clock.setVisible(true);
    }
    function onBlur() { clock.setFocused(false); if (typeof opts.onInterrupt === "function") opts.onInterrupt(); }
    function onFocus() { clock.setFocused(true); }
    function onPageHide() { clock.setVisible(false); if (typeof opts.onInterrupt === "function") opts.onInterrupt(); }

    doc.addEventListener("scroll", onScroll, { capture: true, passive: true });
    doc.addEventListener("wheel", onScroll, { capture: true, passive: true });
    doc.addEventListener("touchstart", onScroll, { capture: true, passive: true });
    doc.addEventListener("touchmove", onScroll, { capture: true, passive: true });
    doc.addEventListener("pointerdown", onPointer, true);
    doc.addEventListener("click", onPointer, true);
    doc.addEventListener("keydown", onKey, true);
    doc.addEventListener("selectionchange", onSelection);
    doc.addEventListener("visibilitychange", onVisibility);
    win.addEventListener("blur", onBlur);
    win.addEventListener("focus", onFocus);
    win.addEventListener("pagehide", onPageHide);

    return {
      take: function () { var sample = clock.take(); if (sample.idleDue) showPrompt(); return sample; },
      activity: activity,
      showPrompt: showPrompt,
      hidePrompt: hidePrompt,
      destroy: function () {
        doc.removeEventListener("scroll", onScroll, true);
        doc.removeEventListener("wheel", onScroll, true);
        doc.removeEventListener("touchstart", onScroll, true);
        doc.removeEventListener("touchmove", onScroll, true);
        doc.removeEventListener("pointerdown", onPointer, true);
        doc.removeEventListener("click", onPointer, true);
        doc.removeEventListener("keydown", onKey, true);
        doc.removeEventListener("selectionchange", onSelection);
        doc.removeEventListener("visibilitychange", onVisibility);
        win.removeEventListener("blur", onBlur);
        win.removeEventListener("focus", onFocus);
        win.removeEventListener("pagehide", onPageHide);
        hidePrompt();
        if (prompt && prompt.parentNode) prompt.parentNode.removeChild(prompt);
      }
    };
  }

  root.JollimoEngagedTime = {
    HEARTBEAT_INTERVAL_MS: HEARTBEAT_INTERVAL_MS,
    IDLE_WINDOW_MS: IDLE_WINDOW_MS,
    MAX_CREDIT_MS: MAX_CREDIT_MS,
    createClock: createClock,
    startReader: startReader
  };
})(typeof window !== "undefined" ? window : globalThis);
