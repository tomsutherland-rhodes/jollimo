(function () {
  "use strict";

  var content = window.POEM_LAB_CONTENT;
  var layout = document.querySelector(".reader-layout");
  var topNav = document.querySelector(".reader-top-nav");
  var marginNotes = document.getElementById("margin-notes");
  var launch = document.querySelector("[data-reader-boost-launch]");
  var readingBody = document.querySelector(".reading-body");
  if (!content || !layout || !topNav || !marginNotes || !launch || !readingBody) return;

  window.__GA_READY__ = false;
  var bookSlug = readingBody.dataset.book || "";
  var unitIndex = Number(readingBody.dataset.chapter) || 1;
  var pageSceneIndex = unitIndex - 1;
  var windowed = readingBody.dataset.wordMode === "window";

  var scenes = content.scenes && content.scenes.length ? content.scenes : [{
    id: "scene-1",
    label: content.section || "Reading",
    setting: "",
    lines: content.lines || [],
    stages: content.stages || [],
  }];
  var allStages = [];
  scenes.forEach(function (scene, sceneIndex) {
    (scene.stages || []).forEach(function (stage) {
      allStages.push(Object.assign({}, stage, { sceneIndex: sceneIndex }));
    });
  });
  var totals = allStages.length;
  if (!totals) return;

  var progressKey = "jollimo-reading-boost-progress:" + content.id;
  var pendingKey = "jollimo-reading-boost-pending:" + content.id;
  var runStartedAt = Date.now();
  var submitted = false;
  var keptLines = new Set();
  var progressRevision = 0;
  var completionSaving = false;
  var completionMessage = "";
  var boostOn = false;
  var collapsed = false;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function initialState() {
    return {
      seed: 1,
      poemId: content.id,
      stageIndex: 0,
      status: "playing",
      found: [],
      missedStages: [],
      awaitingNext: false,
      feedback: { kind: "neutral", text: "", lineId: null },
      wrongCount: 0,
      idleCount: 0,
      reflection: content.reflection || "",
    };
  }

  var state = initialState();

  function isFound(lineId) {
    return state.found.some(function (entry) { return entry.lineId === lineId; });
  }

  function currentStage() {
    return allStages[state.stageIndex] || null;
  }

  function stageIsComplete(stage) {
    return Boolean(stage && stage.targetLineIds && stage.targetLineIds.length && stage.targetLineIds.every(isFound));
  }

  function nextIncompleteStage(fromIndex) {
    for (var pass = 0; pass < 2; pass += 1) {
      var from = pass ? 0 : fromIndex;
      var to = pass ? Math.min(fromIndex, totals) : totals;
      for (var i = from; i < to; i += 1) if (!stageIsComplete(allStages[i])) return i;
    }
    return -1;
  }

  function alignBoostToPage() {
    if (state.status !== "playing" || !currentStage() || currentStage().sceneIndex === pageSceneIndex) return null;
    var target = -1;
    for (var i = 0; i < totals; i += 1) {
      if (allStages[i].sceneIndex === pageSceneIndex) {
        target = nextIncompleteStage(i);
        break;
      }
    }
    if (target !== -1) {
      state.stageIndex = target;
      state.awaitingNext = false;
      state.feedback = { kind: "neutral", text: "", lineId: null };
    }
    return currentStage().sceneIndex !== pageSceneIndex ? readerUnitUrl(currentStage()) : null;
  }

  function validSnapshot(saved) {
    if (!saved || saved.schema !== 1 || !saved.state) return false;
    var candidate = saved.state;
    if (candidate.poemId !== content.id) return false;
    if (!Number.isInteger(candidate.stageIndex) || candidate.stageIndex < 0 || candidate.stageIndex >= totals) return false;
    if (candidate.status !== "playing" && candidate.status !== "won") return false;
    if (!Array.isArray(candidate.found)) return false;
    if (candidate.found.some(function (entry) { return !entry || typeof entry.lineId !== "string"; })) return false;
    return true;
  }

  function restoreProgress() {
    var keys = [progressKey, progressKey + ":previous"];
    for (var i = 0; i < keys.length; i += 1) {
      var saved = null;
      try { saved = JSON.parse(window.localStorage.getItem(keys[i]) || "null"); } catch (error) { saved = null; }
      if (!validSnapshot(saved)) continue;
      state = Object.assign(initialState(), saved.state);
      state.feedback = state.feedback || { kind: "neutral", text: "", lineId: null };
      state.missedStages = Array.isArray(state.missedStages)
        ? state.missedStages.filter(function (index) { return Number.isInteger(index) && index >= 0 && index < totals; })
        : [];
      runStartedAt = Number(saved.runStartedAt) || Date.now();
      submitted = Boolean(saved.submitted);
      keptLines = new Set(Array.isArray(saved.keptLines) ? saved.keptLines : []);
      progressRevision = Number.isInteger(saved.revision) ? saved.revision : 0;
      return;
    }
  }

  function persist() {
    try {
      var previous = window.localStorage.getItem(progressKey);
      if (previous) window.localStorage.setItem(progressKey + ":previous", previous);
      var previousRevision = 0;
      try { previousRevision = Number(JSON.parse(previous || "null") && JSON.parse(previous || "null").revision) || 0; } catch (error) { previousRevision = 0; }
      progressRevision = Math.max(progressRevision, previousRevision) + 1;
      window.localStorage.setItem(progressKey, JSON.stringify({
        schema: 1,
        version: content.version || 1,
        revision: progressRevision,
        savedAt: Date.now(),
        state: state,
        runStartedAt: runStartedAt,
        submitted: submitted,
        keptLines: Array.from(keptLines),
      }));
    } catch (error) { /* The mode still works when storage is blocked. */ }
  }

  var panel = document.createElement("aside");
  panel.className = "reader-boost-panel";
  panel.id = "reader-boost-panel";
  panel.setAttribute("aria-label", "Reading Boost");
  panel.hidden = true;
  panel.innerHTML = [
    '<div class="rbp-stagebar">',
    '  <div class="rbp-barhead">',
    '    <p class="rbp-eyebrow"><span class="rbp-pulse" aria-hidden="true"></span>Reading Boost</p>',
    '    <div class="rbp-actions">',
    '      <button type="button" class="rbp-minimize" data-rbp-minimize aria-label="Collapse Reading Boost">−</button>',
    '      <button type="button" class="rbp-exit" data-rbp-exit aria-label="Close Reading Boost">×</button>',
    '    </div>',
    '  </div>',
    '  <div class="rbp-live">',
    '    <div class="rbp-progress-row"><span id="rbp-progress-label"></span><span class="rbp-progress-track" aria-hidden="true"><span id="page-ribbon-fill"></span></span><span id="rbp-pips" class="rbp-pips" aria-hidden="true"></span></div>',
    '    <p id="stage-count" class="rbp-stagecount"></p>',
    '    <p id="stage-prompt" class="rbp-prompt"></p>',
    '    <p id="stage-help" class="rbp-help"></p>',
    '    <div class="rbp-answerbar">',
    '      <p id="feedback" class="rbp-feedback" role="status" aria-live="polite" hidden></p>',
    '      <button id="next-button" class="rbp-next" type="button" hidden></button>',
    '    </div>',
    '  </div>',
    '  <div id="reflection" class="rbp-reflection" hidden>',
    '    <p class="rbp-eyebrow">Reading Boost · complete</p>',
    '    <h2>You found all ' + totals + ' lines.</h2>',
    '    <p id="reflection-text"></p>',
    '    <p id="rbp-completion-status" class="rbp-completion" role="status" aria-live="polite"></p>',
    '    <div id="second-look" class="rbp-second-look" hidden>',
    '      <p class="rbp-eyebrow">A second look</p>',
    '      <p id="second-look-copy" class="rbp-second-look-copy"></p>',
    '      <button id="second-look-button" class="rbp-second-look-button" type="button">Second look →</button>',
    '    </div>',
    '    <button id="restart-button" class="rbp-replay" type="button">Read again</button>',
    '  </div>',
    '</div>',
  ].join("\n");
  document.body.append(panel);

  var pill = document.createElement("button");
  pill.type = "button";
  pill.className = "rbp-pill";
  pill.hidden = true;
  pill.setAttribute("aria-label", "Open Reading Boost");
  pill.setAttribute("aria-controls", "reader-boost-panel");
  pill.setAttribute("aria-expanded", "false");
  pill.innerHTML = '<span class="rbp-pill-dot" aria-hidden="true"></span><span>Reading Boost</span><span id="rbp-pill-meta" class="rbp-pill-meta"></span><span class="rbp-pill-arrow" aria-hidden="true">↑</span>';
  document.body.append(pill);

  var els = {
    stagebar: panel.querySelector(".rbp-stagebar"),
    live: panel.querySelector(".rbp-live"),
    answerbar: panel.querySelector(".rbp-answerbar"),
    pips: panel.querySelector("#rbp-pips"),
    reflection: panel.querySelector("#reflection"),
    progressLabel: panel.querySelector("#rbp-progress-label"),
    progressFill: panel.querySelector("#page-ribbon-fill"),
    stageCount: panel.querySelector("#stage-count"),
    prompt: panel.querySelector("#stage-prompt"),
    help: panel.querySelector("#stage-help"),
    feedback: panel.querySelector("#feedback"),
    next: panel.querySelector("#next-button"),
    reflectionText: panel.querySelector("#reflection-text"),
    completion: panel.querySelector("#rbp-completion-status"),
    secondLook: panel.querySelector("#second-look"),
    secondLookCopy: panel.querySelector("#second-look-copy"),
    secondLookButton: panel.querySelector("#second-look-button"),
    restart: panel.querySelector("#restart-button"),
    exit: panel.querySelector("[data-rbp-exit]"),
    minimize: panel.querySelector("[data-rbp-minimize]"),
    pillMeta: pill.querySelector("#rbp-pill-meta"),
  };

  var sentenceEls = new Map();

  function domWordTokens() {
    if (!windowed) {
      return Array.prototype.map.call(readingBody.querySelectorAll(".word[data-i]"), function (span) {
        return { text: span.textContent, el: span };
      });
    }
    var tokens = [];
    var walker = document.createTreeWalker(readingBody, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      var value = node.nodeValue || "";
      var expression = /\S+/g;
      var match;
      while ((match = expression.exec(value))) {
        tokens.push({ text: match[0], node: node, start: match.index, end: match.index + match[0].length });
      }
    }
    return tokens;
  }

  function wrapSentences() {
    var scene = scenes[pageSceneIndex];
    if (!scene) return;
    var tokens = domWordTokens();
    var cursor = 0;
    (scene.lines || []).forEach(function (line) {
      if (line.type !== "verse") return;
      var wanted = String(line.text || "").trim().split(/\s+/).filter(Boolean).map(function (word) {
        return word.replace(/_/g, "");
      });
      if (!wanted.length) return;
      var found = -1;
      for (var start = cursor; start <= tokens.length - wanted.length; start += 1) {
        var matched = true;
        for (var offset = 0; offset < wanted.length; offset += 1) {
          if (tokens[start + offset].text !== wanted[offset]) { matched = false; break; }
        }
        if (matched) { found = start; break; }
      }
      if (found < 0) return;
      var first = tokens[found];
      var last = tokens[found + wanted.length - 1];
      var wrapper = document.createElement("span");
      wrapper.className = "rbp-sentence";
      wrapper.dataset.lineId = line.id;
      wrapper.dataset.gaAction = "mark-" + line.id;
      try {
        var range = document.createRange();
        if (windowed) {
          range.setStart(first.node, first.start);
          range.setEnd(last.node, last.end);
        } else {
          if (!first.el || !last.el) throw new Error("missing reader word");
          range.setStartBefore(first.el);
          range.setEndAfter(last.el);
        }
        var fragment = range.extractContents();
        wrapper.appendChild(fragment);
        range.insertNode(wrapper);
        sentenceEls.set(line.id, wrapper);
        wrapper.addEventListener("click", function (event) {
          if (!boostOn) return;
          event.preventDefault();
          event.stopPropagation();
          if (state.status !== "playing" || state.awaitingNext || isFound(line.id)) return;
          if (collapsed) setCollapsed(false);
          step("mark-" + line.id);
        });
        wrapper.addEventListener("keydown", function (event) {
          if (!boostOn || (event.key !== "Enter" && event.key !== " ")) return;
          event.preventDefault();
          event.stopPropagation();
          if (state.status !== "playing" || state.awaitingNext || isFound(line.id)) return;
          if (collapsed) setCollapsed(false);
          step("mark-" + line.id);
        });
        if (windowed) tokens = domWordTokens();
      } catch (error) { /* An unmatched line simply stays unselectable reading text. */ }
      cursor = found + wanted.length;
    });
  }

  function rewrapAfterReaderScroll() {
    if (!windowed || !window.__jollimoWords) return;
    readingBody.querySelectorAll(".rbp-sentence").forEach(function (wrapper) {
      var parent = wrapper.parentNode;
      while (wrapper.firstChild) parent.insertBefore(wrapper.firstChild, wrapper);
      wrapper.remove();
    });
    sentenceEls.clear();
    wrapSentences();
    syncSentenceState();
  }

  function syncSentenceState(feedback) {
    var currentFeedback = feedback || state.feedback || { kind: "neutral", lineId: null };
    sentenceEls.forEach(function (element, lineId) {
      var found = isFound(lineId);
      var missed = currentFeedback.kind === "hint" && currentFeedback.lineId === lineId;
      var justFound = found && currentFeedback.kind === "success" && currentFeedback.lineId === lineId;
      element.classList.toggle("is-found", found);
      element.classList.toggle("is-missed", missed);
      element.classList.toggle("just-found", justFound);
      if (boostOn) {
        var locked = found || state.awaitingNext || state.status !== "playing";
        element.setAttribute("role", "button");
        element.setAttribute("aria-disabled", String(locked));
        element.tabIndex = locked ? -1 : 0;
      } else {
        element.removeAttribute("role");
        element.removeAttribute("aria-disabled");
        element.removeAttribute("tabindex");
      }
    });
  }

  function legalActions() {
    if (state.status !== "playing") return [];
    if (state.awaitingNext) return [{ id: "next", label: "Next line", type: "next" }];
    var stage = currentStage();
    if (!stage) return [];
    var scene = scenes[stage.sceneIndex];
    return (scene.lines || []).filter(function (line) {
      return line.type !== "furniture" && !isFound(line.id);
    }).map(function (line) {
      return { id: "mark-" + line.id, label: line.text, type: "mark" };
    });
  }

  function renderNextLabel() {
    var nextIndex = nextIncompleteStage(state.stageIndex + 1);
    if (nextIndex === -1) return "See reflection →";
    if (nextIndex < state.stageIndex) return "Back to missing line →";
    var nextStage = allStages[nextIndex];
    return nextStage && nextStage.sceneIndex !== currentStage().sceneIndex ? "Next section →" : "Next line →";
  }

  var reduceMotion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

  function sparkBurst(target, power) {
    if (!reduceMotion || reduceMotion.matches) return;
    var layer = document.getElementById("rbp-spark-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "rbp-spark-layer";
      layer.className = "rbp-spark-layer";
      layer.setAttribute("aria-hidden", "true");
      document.body.append(layer);
    }
    var rects = target && target.getClientRects ? Array.prototype.slice.call(target.getClientRects()).filter(function (rect) {
      return rect.width > 0 && rect.height > 0;
    }) : [];
    if (!rects.length) {
      var fallback = target && target.getBoundingClientRect ? target.getBoundingClientRect() : { left: window.innerWidth / 2 - 40, top: window.innerHeight * 0.35, width: 80, height: 20 };
      rects = [fallback];
    }
    var count = Math.round((window.innerWidth < 640 ? 10 : 20) * (power || 1));
    for (var index = 0; index < count; index += 1) {
      var rect = rects[index % rects.length];
      var x = rect.left + rect.width * (0.08 + Math.random() * 0.84);
      var y = rect.top + rect.height * (0.25 + Math.random() * 0.5);
      const dot = document.createElement("span");
      var softDust = index % 3 === 0;
      dot.className = softDust ? "rbp-spark rbp-spark-soft" : "rbp-spark";
      var angle = -Math.PI + Math.random() * Math.PI * 2;
      var distance = (30 + Math.random() * (window.innerWidth < 640 ? 70 : 98)) * (power || 1);
      var size = softDust ? 3 + Math.random() * 3 : 6 + Math.random() * 7;
      dot.style.left = x + "px";
      dot.style.top = y + "px";
      dot.style.width = size + "px";
      dot.style.height = size + "px";
      dot.style.setProperty("--dx", Math.cos(angle) * distance + "px");
      dot.style.setProperty("--dy", Math.sin(angle) * distance - 20 + "px");
      dot.style.setProperty("--spin", Math.random() * 180 - 90 + "deg");
      dot.style.animationDelay = Math.random() * 70 + "ms";
      layer.append(dot);
      dot.addEventListener("animationend", function () { dot.remove(); }, { once: true });
      window.setTimeout(function () { dot.remove(); }, 1500);
    }
  }

  function celebrateWin(target) {
    if (!reduceMotion || reduceMotion.matches) return;
    sparkBurst(target, 1.6);
    window.setTimeout(function () { sparkBurst(target, 1.35); }, 150);
  }

  function render() {
    var won = state.status === "won";
    els.live.hidden = won;
    els.reflection.hidden = !won;
    panel.classList.toggle("is-won", won);
    els.pillMeta.textContent = won ? "Complete" : state.found.length + "/" + totals;
    els.progressLabel.textContent = state.found.length + " of " + totals + " lines found";
    els.progressFill.style.width = Math.round((state.found.length / totals) * 100) + "%";
    els.pips.innerHTML = allStages.map(function (entry, index) {
      var done = entry.targetLineIds && entry.targetLineIds.every(isFound);
      return '<span class="rbp-pip' + (done ? " is-on" : "") + (index === state.stageIndex ? " is-now" : "") + '"></span>';
    }).join("");

    if (won) {
      els.reflectionText.textContent = content.reflection || "You found the evidence. Stay with the line you noticed.";
      els.completion.textContent = completionMessage;
      els.completion.hidden = !completionMessage;
      var missedStages = state.missedStages || [];
      els.secondLook.hidden = !missedStages.length;
      if (missedStages.length) {
        els.secondLookCopy.textContent = missedStages.length === 1
          ? "One prompt is worth another look. No score, no penalty — just the line."
          : missedStages.length + " prompts are worth another look. No score, no penalty — just the lines.";
      }
      els.restart.hidden = false;
      syncSentenceState();
      return;
    }

    var stage = currentStage();
    if (!stage) return;
    var scene = scenes[stage.sceneIndex];
    els.stageCount.textContent = "Stage " + (state.stageIndex + 1) + " of " + totals;
    els.prompt.textContent = stage.prompt || "";
    els.help.textContent = state.awaitingNext ? "Line found. Read the note, then continue." : "Select the sentence in the text that answers the prompt.";

    var feedback = state.feedback || { kind: "neutral", text: "", lineId: null };
    if (feedback.text) {
      els.feedback.hidden = false;
      els.feedback.textContent = feedback.text;
      els.feedback.dataset.kind = feedback.kind || "neutral";
    } else {
      els.feedback.hidden = true;
      els.feedback.textContent = "";
      els.feedback.removeAttribute("data-kind");
    }
    els.answerbar.hidden = !feedback.text && !state.awaitingNext;

    els.next.hidden = !state.awaitingNext;
    els.next.textContent = state.awaitingNext ? renderNextLabel() : "";
    syncSentenceState(feedback);
  }

  function step(action) {
    if (state.status !== "playing") return clone(state);
    var id = typeof action === "string" ? action : action && action.id;
    if (!id) return clone(state);

    if (state.awaitingNext) {
      if (id !== "next") return clone(state);
      var nextIndex = nextIncompleteStage(state.stageIndex + 1);
      if (nextIndex === -1) {
        state.status = "won";
        state.awaitingNext = false;
        var lastLineId = currentStage().targetLineIds[0];
        state.feedback = { kind: "success", text: "All " + totals + " lines found. Your evidence stays on the page.", lineId: lastLineId };
        persist();
        render();
        submitCompletion();
        celebrateWin(sentenceEls.get(lastLineId));
      } else {
        state.stageIndex = nextIndex;
        state.awaitingNext = false;
        state.feedback = { kind: "neutral", text: "", lineId: null };
        persist();
        if (currentStage().sceneIndex !== pageSceneIndex) {
          window.location.assign(readerUnitUrl(currentStage()));
          return clone(state);
        }
        render();
        els.prompt.classList.remove("rbp-prompt-swap");
        void els.prompt.offsetWidth;
        els.prompt.classList.add("rbp-prompt-swap");
      }
      return clone(state);
    }

    if (id.indexOf("mark-") !== 0) return clone(state);
    var lineId = id.slice("mark-".length);
    var stage = currentStage();
    if (!stage || isFound(lineId)) return clone(state);

    if (stage.targetLineIds && stage.targetLineIds.indexOf(lineId) !== -1) {
      state.found.push({
        lineId: lineId,
        stageId: stage.id,
        label: stage.annotation || "Annotation",
      });
      if (stage.targetLineIds.every(function (target) { return isFound(target); })) state.awaitingNext = true;
      state.feedback = { kind: "success", text: stage.success || "Annotation placed.", lineId: lineId };
      persist();
      render();
      autoKeepLine(stage, lineId);
      var foundSentence = sentenceEls.get(lineId);
      if (foundSentence) sparkBurst(foundSentence, 1);
      panel.classList.remove("just-correct");
      void panel.offsetWidth;
      panel.classList.add("just-correct");
    } else {
      if (state.missedStages.indexOf(state.stageIndex) === -1) state.missedStages.push(state.stageIndex);
      state.wrongCount += 1;
      state.feedback = { kind: "hint", text: stage.hint || "Not that line. Try another line.", lineId: lineId };
      persist();
      render();
    }
    return clone(state);
  }

  function autoKeepLine(stage, lineId) {
    if (!stage || !stage.note || keptLines.has(lineId)) return;
    var source = stage.note;
    var form = new URLSearchParams({
      book: source.book,
      chapter: String(source.chapter),
      unit: source.unit,
      from: String(source.fromWord),
      to: String(source.toWord),
      quote: source.quote,
      body: stage.success || "A line I kept from Reading Boost.",
      tag: "observation",
      auto: "yes",
    });
    if (window.__JollimoOutbox) {
      window.__JollimoOutbox.enqueueNote(form).then(function () {
        keptLines.add(lineId);
        persist();
      }).catch(function () {});
      return;
    }
    fetch("/note", { method: "POST", body: form, credentials: "same-origin" }).then(function (response) {
      if (!response.ok) return;
      keptLines.add(lineId);
      persist();
    }).catch(function () {});
  }

  function completionStatus(text) {
    completionMessage = text || "";
    els.completion.textContent = completionMessage;
    els.completion.hidden = !completionMessage;
  }

  function submitCompletion() {
    if (submitted || completionSaving || state.status !== "won") return;
    completionSaving = true;
    var seconds = Math.max(1, Math.min(3600, Math.round((Date.now() - runStartedAt) / 1000)));
    var form = new URLSearchParams({
      game: content.id,
      version: String(content.version || 1),
      scenes: String(scenes.length),
      stages: String(totals),
      found: String(state.found.length),
      wrong: String(state.wrongCount || 0),
      seconds: String(seconds),
      completed: "yes",
    });
    try { window.localStorage.setItem(pendingKey, form.toString()); } catch (error) {}
    fetch("/game-session", { method: "POST", body: form, credentials: "same-origin" }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          completionStatus(response.status === 401 ? "You finished. Sign in to save this run to the Boost Board." : data.error || "You finished. The score could not be saved yet.");
          return;
        }
        submitted = true;
        persist();
        try { window.localStorage.removeItem(pendingKey); } catch (error) {}
        completionStatus(data.recorded === false ? "This Reading Boost is already saved for this week." : "Saved to your weekly reading.");
      });
    }).catch(function () {
      completionStatus("You finished. The connection dropped before the score was saved.");
    }).finally(function () {
      completionSaving = false;
    });
  }

  function reset() {
    state = initialState();
    runStartedAt = Date.now();
    submitted = false;
    keptLines.clear();
    completionStatus("");
    persist();
    if (allStages[0].sceneIndex !== pageSceneIndex) {
      window.location.assign(readerUnitUrl(allStages[0]));
      return clone(state);
    }
    render();
    return clone(state);
  }

  function startSecondLook() {
    if (state.status !== "won" || !Array.isArray(state.missedStages) || !state.missedStages.length) return clone(state);
    var queue = state.missedStages.filter(function (index) {
      return Number.isInteger(index) && allStages[index];
    }).slice().sort(function (a, b) { return a - b; });
    if (!queue.length) return clone(state);
    state.found = state.found.filter(function (entry) {
      return !queue.some(function (index) { return allStages[index].targetLineIds.indexOf(entry.lineId) !== -1; });
    });
    state.stageIndex = queue[0];
    state.status = "playing";
    state.awaitingNext = false;
    state.feedback = { kind: "neutral", text: "", lineId: null };
    state.missedStages = [];
    persist();
    if (currentStage().sceneIndex !== pageSceneIndex) {
      window.location.assign(readerUnitUrl(currentStage()));
      return clone(state);
    }
    render();
    return clone(state);
  }

  function shouldStartBoosted() {
    var params = new URLSearchParams(window.location.search);
    return params.get("boost") === "1" || window.location.pathname.indexOf("/games/") === 0;
  }

  function readerUnitUrl(stage) {
    return "/book/" + encodeURIComponent(bookSlug) + "/" + (stage.sceneIndex + 1) + "/?boost=1";
  }

  function syncBoostVisibility() {
    panel.hidden = !boostOn || collapsed;
    pill.hidden = !boostOn || !collapsed;
    pill.setAttribute("aria-expanded", String(boostOn && !collapsed));
    document.body.classList.toggle("reader-boost-expanded", boostOn && !collapsed);
    document.body.classList.toggle("reader-boost-collapsed", boostOn && collapsed);
  }

  function setCollapsed(value) {
    if (!boostOn) return;
    collapsed = Boolean(value);
    syncBoostVisibility();
    if (collapsed) pill.focus({ preventScroll: true });
    else if (document.activeElement === pill) els.minimize.focus({ preventScroll: true });
  }

  function setBoost(on, opts) {
    boostOn = Boolean(on);
    if (!boostOn) collapsed = false;
    marginNotes.hidden = boostOn;
    document.body.classList.toggle("reader-boost-on", boostOn);
    launch.setAttribute("aria-expanded", String(boostOn));
    launch.textContent = boostOn ? "Boost active" : "Boost this text →";
    if (!opts || !opts.silent) {
      var url = new URL(window.location.href);
      if (boostOn) url.searchParams.set("boost", "1");
      else url.searchParams.delete("boost");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    if (boostOn) {
      var targetUrl = alignBoostToPage();
      if (targetUrl) { window.location.assign(targetUrl); return; }
      collapsed = false;
      render();
    } else syncSentenceState();
    syncBoostVisibility();
  }

  launch.addEventListener("click", function (event) {
    event.preventDefault();
    if (boostOn) setCollapsed(false);
    else setBoost(true);
  });
  els.exit.addEventListener("click", function () {
    setBoost(false);
    launch.focus({ preventScroll: true });
  });
  els.minimize.addEventListener("click", function () { setCollapsed(true); });
  pill.addEventListener("click", function () { setCollapsed(false); });
  els.next.addEventListener("click", function () { step("next"); });
  els.restart.addEventListener("click", function () { reset(); });
  els.secondLookButton.addEventListener("click", function () { startSecondLook(); });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && boostOn && (panel.contains(document.activeElement) || document.activeElement === pill)) {
      setBoost(false);
      launch.focus({ preventScroll: true });
    }
  });

  window.__GA__ = {
    version: 1,
    reset: reset,
    secondLook: startSecondLook,
    state: function () { return clone(state); },
    status: function () { return state.status; },
    legalActions: function () { return clone(legalActions()); },
    step: step,
    progress: function () { return totals ? state.found.length / totals : 0; },
    snapshot: function () { return clone(state); },
  };

  if (windowed && window.__jollimoWords && typeof window.__jollimoWords.onChange === "function") {
    window.__jollimoWords.onChange(rewrapAfterReaderScroll);
  }
  restoreProgress();
  var startBoosted = shouldStartBoosted();
  if (startBoosted) {
    var startTarget = alignBoostToPage();
    if (startTarget) { window.location.replace(startTarget); return; }
  }
  wrapSentences();
  if (state.status === "won") {
    if (submitted) completionStatus("Saved to your weekly reading.");
    else submitCompletion();
  }
  setBoost(startBoosted, { silent: false });
  if (!boostOn) render();
  window.__GA_READY__ = true;
})();
