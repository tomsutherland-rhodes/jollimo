(function () {
  "use strict";

  window.__GA_READY__ = false;

  const content = window.POEM_LAB_CONTENT;
  const $ = (id) => document.getElementById(id);
  const scenes = content?.scenes?.length
    ? content.scenes
    : [{ id: "scene-1", label: content?.section || "Scene", short: content?.section || "1", setting: "", lines: content?.lines || [], stages: content?.stages || [] }];
  const allStages = scenes.flatMap((scene, sceneIndex) => scene.stages.map((stage) => ({ ...stage, sceneIndex })));
  const totals = allStages.reduce((sum, stage) => sum + stage.targetLineIds.length, 0);
  const linesById = new Map();
  const lineSceneById = new Map();
  for (const [sceneIndex, scene] of scenes.entries()) {
    for (const line of scene.lines) {
      if (!line.id) continue;
      linesById.set(line.id, line);
      lineSceneById.set(line.id, sceneIndex);
    }
  }

  const isMidsummer = content?.id === "midsummer-whole-play";
  const VOICE_GROUP_ORDER = isMidsummer
    ? ["The court", "The lovers", "The wood", "The mechanicals", "The play", "Everyone"]
    : ["Voices"];
  const VOICE_GROUPS = isMidsummer
    ? [
        ["The court", new Set(["THESEUS", "HIPPOLYTA", "EGEUS", "PHILOSTRATE"])],
        ["The lovers", new Set(["HERMIA", "LYSANDER", "DEMETRIUS", "HELENA"])],
        ["The wood", new Set(["OBERON", "TITANIA", "PUCK", "Fairy", "PEASEBLOSSOM", "COBWEB", "MOTH", "MUSTARDSEED"])],
        ["The mechanicals", new Set(["QUINCE", "SNUG", "BOTTOM", "FLUTE", "SNOUT", "STARVELING"])],
        ["The play", new Set(["Prologue", "Wall", "Pyramus", "Thisbe", "Lion", "Moonshine"])],
        ["Everyone", new Set(["ALL"])],
      ]
    : [];
  const voiceGroupFor = (speaker) => isMidsummer ? (VOICE_GROUPS.find(([, names]) => names.has(speaker))?.[0] || "Everyone") : "Voices";

  function voiceCountsFor(selectedScenes) {
    const counts = new Map();
    for (const scene of selectedScenes) {
      let speaker = null;
      for (const line of scene.lines) {
        if ((line.type || "verse") === "speaker") {
          speaker = line.text;
          if (!counts.has(speaker)) counts.set(speaker, 0);
        } else if ((line.type || "verse") === "verse" && speaker) {
          counts.set(speaker, (counts.get(speaker) || 0) + 1);
        }
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  const voiceViews = {
    whole: {
      label: "Whole play",
      title: "Who holds the floor?",
      note: "Spoken verse lines across all nine scenes, grouped by who belongs where.",
      counts: voiceCountsFor(scenes),
    },
    scene: {
      label: "Act I · Scene 1",
      title: "Who holds the floor at court?",
      note: "Spoken verse lines in the opening scene. Look for who has almost no voice.",
      counts: voiceCountsFor(scenes.slice(0, 1)),
    },
  };
  let voiceView = "whole";
  let state;
  let runStartedAt = Date.now();
  let submitted = false;
  let completionSaving = false;
  let lastPromptKey = "";
  let progressRevision = 0;
  let progressLocked = false;
  let progressWarned = false;
  let curtainTimer = null;
  const keptLines = new Set();
  const canKeepNotes = window.location.pathname.startsWith("/games/");

  function isVerse(line) {
    return (line.type || "verse") === "verse";
  }

  function isFound(lineId) {
    return state.found.some((entry) => entry.lineId === lineId);
  }

  function currentStage() {
    return allStages[state.stageIndex] || null;
  }

  function currentSceneIndex() {
    return currentStage()?.sceneIndex ?? 0;
  }

  function currentScene() {
    return scenes[currentSceneIndex()] || scenes[0];
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function initialState(seed) {
    return {
      seed: Number.isInteger(Number(seed)) ? Number(seed) : 1,
      poemId: content.id,
      stageIndex: 0,
      status: "playing",
      found: [],
      awaitingNext: false,
      feedback: { kind: "neutral", text: "", lineId: null },
      wrongCount: 0,
      idleCount: 0,
      reflection: content.reflection || "",
    };
  }

  function legalActions() {
    if (state.status !== "playing") return [];
    const idle = { id: "idle", label: content.idleLabel || "Pause", idle: true };
    const stage = currentStage();
    if (!stage) return [idle];
    if (state.awaitingNext) {
      const final = state.stageIndex >= allStages.length - 1;
      const nextStage = allStages[state.stageIndex + 1];
      const label = final ? "See reflection" : nextStage?.sceneIndex !== stage.sceneIndex ? "Next scene" : "Next line";
      return [{ id: "next", label, type: "next" }, idle];
    }
    const scene = scenes[stage.sceneIndex];
    const actions = scene.lines
      .filter((line) => isVerse(line) && !isFound(line.id))
      .map((line) => ({ id: `mark-${line.id}`, label: line.text, type: "mark" }));
    actions.push(idle);
    return actions;
  }

  function step(action) {
    if (state.status !== "playing") return clone(state);
    const id = typeof action === "string" ? action : action && action.id;
    if (!id) return clone(state);

    if (id === "idle") {
      state.idleCount += 1;
      if (!state.awaitingNext) {
        state.feedback = { kind: "neutral", text: "Take a breath. The line can wait.", lineId: null };
      }
      render();
      return clone(state);
    }

    if (state.awaitingNext) {
      if (id !== "next") return clone(state);
      const previousScene = currentSceneIndex();
      if (state.stageIndex >= allStages.length - 1) {
        state.status = "won";
        state.awaitingNext = false;
        state.feedback = { kind: "success", text: `All ${totals} lines found. Your evidence stays on the page.`, lineId: null };
      } else {
        state.stageIndex += 1;
        state.awaitingNext = false;
        state.feedback = { kind: "neutral", text: "", lineId: null };
      }
      render();
      if (state.status === "won") {
        clearTimeout(curtainTimer);
        const curtain = $("curtain");
        if (curtain) { curtain.classList.remove("show"); curtain.hidden = true; }
        submitCompletion();
        window.setTimeout(celebrateWin, 80);
        window.setTimeout(() => window.scrollTo(0, 0), 50);
      } else if (currentSceneIndex() !== previousScene) {
        showCurtain(currentScene());
        window.setTimeout(() => window.scrollTo(0, 0), 50);
      }
      return clone(state);
    }

    if (!id.startsWith("mark-")) return clone(state);
    const lineId = id.slice("mark-".length);
    const stage = currentStage();
    if (!stage || isFound(lineId)) return clone(state);

    if (stage.targetLineIds.includes(lineId)) {
      state.found.push({
        lineId,
        stageId: stage.id,
        label: stage.annotation || "Annotation",
      });
      const stageDone = stage.targetLineIds.every((target) => isFound(target));
      if (stageDone) {
        state.awaitingNext = true;
        // On phones the prompt lives in a collapsible bottom sheet. Re-open it
        // so the Next line / Next scene button is visible after a correct line.
        const sheet = $("reading-panel");
        if (sheet) sheet.classList.remove("sheet-collapsed");
        const sheetToggle = $("sheet-toggle");
        if (sheetToggle) sheetToggle.setAttribute("aria-expanded", "true");
      }
      state.feedback = { kind: "success", text: stage.success || "Annotation placed.", lineId };
      window.requestAnimationFrame(() => {
        const foundButton = [...document.querySelectorAll(".poem-line")].find((item) => item.dataset.lineId === lineId);
        if (foundButton) sparkBurst(foundButton);
      });
    } else {
      state.wrongCount += 1;
      state.feedback = {
        kind: "hint",
        text: stage.hint || "Not that line. Try another line.",
        lineId,
      };
    }
    render();
    if (state.feedback.kind === "success" && state.feedback.lineId === lineId) autoKeepLine(stage, lineId);
    return clone(state);
  }

  function showCurtain(scene) {
    const overlay = $("curtain");
    if (!overlay || !scene) return;
    $("curtain-kicker").textContent = scene.label.replace(", ", " · ");
    $("curtain-title").textContent = scene.setting || scene.label;
    $("curtain-setting").textContent = "Turn the page.";
    overlay.hidden = false;
    overlay.classList.remove("show");
    void overlay.offsetWidth;
    overlay.classList.add("show");
    clearTimeout(curtainTimer);
    curtainTimer = window.setTimeout(() => {
      overlay.classList.remove("show");
      overlay.hidden = true;
    }, 1100);
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function sparkBurst(center, power = 1) {
    if (prefersReducedMotion()) return;
    let layer = document.getElementById("glow-spark-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "glow-spark-layer";
      layer.className = "glow-spark-layer";
      layer.setAttribute("aria-hidden", "true");
      document.body.append(layer);
    }
    const rect = center.getBoundingClientRect ? center.getBoundingClientRect() : null;
    const x = rect ? rect.left + rect.width * 0.78 : center.x;
    const y = rect ? rect.top + Math.min(rect.height * 0.45, 42) : center.y;
    const count = Math.round((window.innerWidth < 640 ? 8 : 14) * power);
    for (let index = 0; index < count; index += 1) {
      const dot = document.createElement("span");
      dot.className = "glow-spark";
      const angle = -Math.PI + Math.random() * Math.PI * 2;
      const distance = (28 + Math.random() * 72) * power;
      dot.style.left = `${x}px`;
      dot.style.top = `${y}px`;
      dot.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
      dot.style.setProperty("--dy", `${Math.sin(angle) * distance - 18}px`);
      dot.style.setProperty("--spin", `${Math.random() * 180 - 90}deg`);
      dot.style.width = dot.style.height = `${3 + Math.random() * 5}px`;
      dot.style.animationDelay = `${Math.random() * 70}ms`;
      layer.append(dot);
      dot.addEventListener("animationend", () => dot.remove(), { once: true });
      window.setTimeout(() => dot.remove(), 1400);
    }
    window.setTimeout(() => { if (!layer.children.length) layer.remove(); }, 1600);
  }

  function celebrateWin() {
    if (prefersReducedMotion()) return;
    sparkBurst({ x: window.innerWidth / 2, y: Math.min(window.innerHeight * 0.28, 300) }, 1.8);
    window.setTimeout(() => sparkBurst({ x: window.innerWidth / 2, y: Math.min(window.innerHeight * 0.3, 320) }, 2.1), 180);
  }

  function paintPips() {
    const root = $("stage-pips");
    if (!root) return;
    root.replaceChildren();
    for (const [index, stage] of allStages.entries()) {
      const pip = document.createElement("span");
      const done = stage.targetLineIds.every((lineId) => isFound(lineId));
      const atSceneStart = index === 0 || allStages[index - 1].sceneIndex !== stage.sceneIndex;
      pip.className = `stage-pip${done ? " done" : ""}${index === state.stageIndex && state.status === "playing" ? " current" : ""}${atSceneStart ? " scene-start" : ""}`;
      pip.title = `${stage.annotation || "Stage"} · ${stage.sceneId}`;
      root.append(pip);
    }
  }

  function renderLines(scene, legalIds) {
    const linesRoot = $("poem-lines");
    linesRoot.replaceChildren();
    for (const [index, line] of (scene?.lines || []).entries()) {
      const kind = line.type || "verse";
      if (kind === "speaker") {
        const speaker = document.createElement("p");
        speaker.className = "speaker-label";
        speaker.textContent = line.text;
        linesRoot.append(speaker);
        continue;
      }
      if (kind === "stage") {
        const direction = document.createElement("p");
        direction.className = "stage-direction";
        direction.textContent = line.text;
        linesRoot.append(direction);
        continue;
      }
      const wrap = document.createElement("div");
      wrap.className = "line-row";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "poem-line";
      button.dataset.lineId = line.id;
      const foundEntry = state.found.find((entry) => entry.lineId === line.id);
      if (foundEntry) button.classList.add("found");
      if (state.feedback.kind === "success" && state.feedback.lineId === line.id) button.classList.add("just-found");
      if (state.feedback.kind === "hint" && state.feedback.lineId === line.id) button.classList.add("just-hint");
      button.disabled = state.status !== "playing" || state.awaitingNext || Boolean(foundEntry);
      const actionId = `mark-${line.id}`;
      if (legalIds.has(actionId)) {
        button.dataset.gaAction = actionId;
        button.addEventListener("click", () => step(actionId));
      }
      const number = document.createElement("span");
      number.className = "line-number";
      number.textContent = String(line.number ?? index + 1);
      const text = document.createElement("span");
      text.className = "line-text";
      text.textContent = line.text;
      button.append(number, text);
      if (foundEntry) {
        const chip = document.createElement("span");
        chip.className = "line-annotation";
        chip.textContent = foundEntry.label;
        button.append(chip);
      }
      wrap.append(button);
      if (state.feedback.lineId === line.id) {
        const note = document.createElement("p");
        note.className = `line-feedback ${state.feedback.kind}`;
        note.dataset.feedbackLine = line.id;
        note.setAttribute("role", "status");
        const label = document.createElement("strong");
        label.textContent = state.feedback.kind === "success" ? (foundEntry?.label || "Found") : "Hint";
        note.append(label, document.createTextNode(` ${state.feedback.text}`));
        const feedbackStage = currentStage();
        if (state.feedback.kind === "success" && canKeepNotes && feedbackStage?.note) {
          const keep = document.createElement("button");
          keep.type = "button";
          keep.className = "keep-line";
          const kept = keptLines.has(line.id);
          keep.disabled = kept;
          keep.textContent = kept ? "Kept in your Jollimo notes" : "Keep this line in my Jollimo notes";
          if (!kept) keep.addEventListener("click", () => keepLine(feedbackStage, line.id, keep));
          note.append(keep);
        }
        wrap.append(note);
      }
      linesRoot.append(wrap);
    }
    if (state.feedback.lineId) {
      window.requestAnimationFrame(() => {
        const note = document.querySelector("[data-feedback-line]");
        if (note) note.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    }
  }

  function renderFound(sceneIndex, won) {
    const root = $("found-list");
    const label = $("found-label");
    root.replaceChildren();
    const entries = won ? state.found : state.found.filter((entry) => lineSceneById.get(entry.lineId) === sceneIndex);
    label.hidden = entries.length === 0;
    label.textContent = won ? `Your prompt book · ${entries.length} lines` : "In your prompt book";
    for (const entry of entries) {
      const note = document.createElement("div");
      note.className = "margin-note";
      const top = document.createElement("span");
      top.className = "margin-label";
      const scene = scenes[lineSceneById.get(entry.lineId)];
      top.textContent = won ? `${entry.label} · ${scene?.short || ""}` : entry.label;
      const quote = document.createElement("span");
      quote.className = "margin-quote";
      quote.textContent = linesById.get(entry.lineId)?.text || "";
      note.append(top, quote);
      root.append(note);
    }
  }

  function renderVoiceMap() {
    const view = voiceViews[voiceView] || voiceViews.whole;
    $("voice-title").textContent = view.title;
    $("voice-note").textContent = view.note;
    const tabs = $("voice-tabs");
    tabs.replaceChildren();
    for (const [key, data] of Object.entries(voiceViews)) {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = `voice-tab${key === voiceView ? " active" : ""}`;
      tab.textContent = data.label;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(key === voiceView));
      tab.addEventListener("click", () => {
        voiceView = key;
        renderVoiceMap();
      });
      tabs.append(tab);
    }
    const bars = $("voice-bars");
    bars.replaceChildren();
    const max = Math.max(1, ...view.counts.map(([, count]) => count));
    const byGroup = new Map(VOICE_GROUP_ORDER.map((group) => [group, []]));
    for (const [speaker, count] of view.counts) byGroup.get(voiceGroupFor(speaker))?.push([speaker, count]);
    for (const group of VOICE_GROUP_ORDER) {
      const entries = byGroup.get(group);
      if (!entries.length) continue;
      const heading = document.createElement("p");
      heading.className = "voice-group";
      heading.textContent = group;
      bars.append(heading);
      for (const [speaker, count] of entries) {
        const row = document.createElement("div");
        row.className = `voice-row${count <= 2 ? " quiet" : ""}`;
        const name = document.createElement("span");
        name.className = "voice-name";
        name.textContent = speaker;
        const bar = document.createElement("span");
        bar.className = "voice-bar";
        const fill = document.createElement("span");
        fill.className = "voice-bar-fill";
        fill.style.width = `${(count / max) * 100}%`;
        bar.append(fill);
        const value = document.createElement("span");
        value.className = "voice-count";
        value.textContent = String(count);
        row.append(name, bar, value);
        bars.append(row);
      }
    }
    const tableRoot = $("voice-table");
    if (tableRoot) {
      tableRoot.replaceChildren();
      const table = document.createElement("table");
      table.className = "voice-table";
      const head = document.createElement("thead");
      const headRow = document.createElement("tr");
      for (const heading of ["Speaker", "Group", "Lines"]) {
        const cell = document.createElement("th");
        cell.scope = "col";
        cell.textContent = heading;
        headRow.append(cell);
      }
      head.append(headRow);
      const body = document.createElement("tbody");
      for (const [speaker, count] of view.counts) {
        const row = document.createElement("tr");
        for (const value of [speaker, voiceGroupFor(speaker), String(count)]) {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.append(cell);
        }
        body.append(row);
      }
      table.append(head, body);
      tableRoot.append(table);
    }
  }

  function render() {
    const stage = currentStage();
    const scene = currentScene();
    const sceneIndex = currentSceneIndex();
    const legal = legalActions();
    const legalIds = new Set(legal.map((action) => action.id));
    const won = state.status === "won";

    const sceneLabel = scene?.label && scene.label !== content.title ? scene.label : "";
    document.title = ["Reading Boost", content.title, sceneLabel].filter(Boolean).join(" — ");
    $("poem-title").textContent = content.title;
    $("poem-author").textContent = [content.author, sceneLabel].filter(Boolean).join(" · ");
    $("poem-source").textContent = content.source || "";
    $("shell-badge").hidden = !content.placeholder;
    $("scene-setting").textContent = scene?.setting || "";

    const map = $("scene-map");
    if (map) {
      map.replaceChildren();
      for (const [index, item] of scenes.entries()) {
        const sceneStages = allStages.filter((entry) => entry.sceneIndex === index);
        const targets = sceneStages.reduce((sum, entry) => sum + entry.targetLineIds.length, 0);
        const foundCount = state.found.filter((entry) => lineSceneById.get(entry.lineId) === index).length;
        const chip = document.createElement("span");
        chip.className = `scene-chip${index === sceneIndex ? " current" : ""}${targets > 0 && foundCount >= targets ? " complete" : ""}`;
        chip.title = item.label;
        chip.textContent = `${targets > 0 && foundCount >= targets ? "✓ " : ""}${item.short || item.label}`;
        map.append(chip);
      }
    }

    renderLines(scene, legalIds);
    paintPips();

    if (stage && !won) {
      const stageFound = stage.targetLineIds.filter((lineId) => isFound(lineId)).length;
      $("stage-count").textContent = `${scene?.short || "Scene"} · Stage ${state.stageIndex + 1} of ${allStages.length} · ${stageFound} of ${stage.targetLineIds.length} found`;
      $("cue-kicker").textContent = `The prompt · ${stage.annotation || "close reading"}${stage.depth ? ` · ${stage.depth}` : ""}`;
      $("stage-prompt").textContent = stage.prompt;
      $("stage-help").textContent = state.awaitingNext
        ? "You found the line. Read the result, then continue."
        : "Choose the line that answers the prompt.";
    } else {
      $("stage-count").textContent = "Curtain call";
      $("cue-kicker").textContent = "The play, read closely";
      $("stage-prompt").textContent = "Your Prompt Book";
      $("stage-help").textContent = `${totals} lines across nine scenes. No score — just the evidence you found.`;
    }
    const promptKey = `${state.stageIndex}|${state.status}`;
    if (promptKey !== lastPromptKey) {
      lastPromptKey = promptKey;
      const promptElement = $("stage-prompt");
      promptElement.classList.remove("prompt-swap");
      void promptElement.offsetWidth;
      promptElement.classList.add("prompt-swap");
    }

    const feedback = $("feedback");
    feedback.className = "feedback" + (state.feedback.kind && state.feedback.kind !== "neutral" ? ` ${state.feedback.kind}` : "");
    feedback.textContent = state.feedback.lineId ? "" : state.feedback.text || "";

    renderFound(sceneIndex, won);

    const next = $("next-button");
    const canNext = state.status === "playing" && state.awaitingNext;
    next.hidden = !canNext;
    next.dataset.gaAction = canNext ? "next" : "";
    if (canNext) {
      next.textContent = legal.find((action) => action.id === "next")?.label || "Next";
      next.onclick = () => step("next");
    } else {
      next.onclick = null;
    }

    const reflection = $("reflection");
    const reflectionText = $("reflection-text");
    reflection.hidden = !won;
    reflectionText.textContent = content.reflection || "";
    const readingPanel = document.querySelector(".reading-panel");
    if (readingPanel) {
      readingPanel.classList.toggle("won", won);
      if (won) {
        readingPanel.classList.remove("sheet-collapsed");
        $("sheet-toggle")?.setAttribute("aria-expanded", "true");
      }
    }
    document.body.classList.toggle("reading-won", won);

    const progressFill = $("progress-fill");
    const percent = totals ? Math.round((state.found.length / totals) * 100) : 0;
    if (progressFill) progressFill.style.width = `${percent}%`;
    const ribbonFill = $("page-ribbon-fill");
    if (ribbonFill) ribbonFill.style.height = `${percent}%`;
    const progress = $("progress");
    if (progress) {
      progress.setAttribute("aria-valuemax", String(totals));
      progress.setAttribute("aria-valuenow", String(state.found.length));
    }

    const voiceMap = $("voice-map");
    if (voiceMap) {
      const showVoices = won && (voiceViews.whole.counts.length > 0 || voiceViews.scene.counts.length > 0);
      voiceMap.hidden = !showVoices;
      if (showVoices) renderVoiceMap();
    }

    const restart = $("restart-button");
    const canRestart = won || state.stageIndex > 0 || state.found.length > 0;
    restart.hidden = !canRestart;
    restart.textContent = won ? "Read again" : "Start over";
    restart.onclick = canRestart ? () => {
      reset(state.seed);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } : null;

    const footer = $("footer");
    footer.replaceChildren();
    const note = document.createElement("span");
    note.className = "footer-note";
    note.textContent = "A play, a line, a second look.";
    footer.append(note);
    const idle = legal.find((action) => action.idle);
    if (idle) {
      const idleButton = document.createElement("button");
      idleButton.type = "button";
      idleButton.className = "line-action";
      idleButton.textContent = idle.label || "Pause";
      idleButton.dataset.gaAction = "idle";
      idleButton.addEventListener("click", () => step("idle"));
      footer.append(idleButton);
    }
    saveProgress();
  }

  function progressKey() {
    return `jollimo-reading-boost-progress:${content.id}`;
  }

  function validProgressSnapshot(saved) {
    if (!saved || saved.schema !== 1 || saved.version !== (content.version || 1) || !saved.state) return false;
    const candidate = saved.state;
    if (candidate.poemId !== content.id) return false;
    if (!Number.isInteger(candidate.stageIndex) || candidate.stageIndex < 0 || candidate.stageIndex >= allStages.length) return false;
    if (candidate.status !== "playing" && candidate.status !== "won") return false;
    if (!Array.isArray(candidate.found)) return false;
    const validTargets = new Set(allStages.flatMap((stage) => stage.targetLineIds));
    const seen = new Set();
    if (candidate.found.some((entry) => !entry || !validTargets.has(entry.lineId) || seen.has(entry.lineId) || !seen.add(entry.lineId))) return false;
    if (candidate.status === "won" && candidate.found.length !== validTargets.size) {
      // A completed three-stage pilot from before the synthesis ladder points
      // at the new fourth stage instead of being discarded.
      const previousTargets = new Set(allStages.slice(0, -1).flatMap((stage) => stage.targetLineIds));
      if (candidate.found.length !== previousTargets.size || ![...previousTargets].every((lineId) => candidate.found.some((entry) => entry.lineId === lineId))) return false;
    }
    if (!Number.isFinite(Number(candidate.wrongCount)) || !Number.isFinite(Number(candidate.idleCount))) return false;
    if (candidate.feedback != null && typeof candidate.feedback !== "object") return false;
    return true;
  }

  function saveProgress() {
    if (!location.pathname.startsWith("/games/")) return;
    if (progressLocked) return;
    try {
      const key = progressKey();
      let existing = null;
      try { existing = JSON.parse(window.localStorage.getItem(key) || "null"); } catch {}
      const existingRevision = Number.isInteger(existing?.revision) ? existing.revision : 0;
      const existingIsSameGame = existing && existing.schema === 1 && existing.version === (content.version || 1) && existing.state?.poemId === content.id;
      if (existingIsSameGame && existingRevision > progressRevision) {
        progressLocked = true;
        completionStatus("Progress was updated in another tab. Refresh this tab to continue from the newer save.");
        return;
      }
      const previous = window.localStorage.getItem(key);
      if (previous) {
        try { window.localStorage.setItem(key + ":previous", previous); } catch {}
      }
      window.localStorage.setItem(key, JSON.stringify({
        schema: 1,
        version: content.version || 1,
        revision: progressRevision + 1,
        savedAt: Date.now(),
        state,
        runStartedAt,
        submitted,
        keptLines: [...keptLines],
      }));
      progressRevision += 1;
    } catch {
      if (!progressWarned) {
        progressWarned = true;
        completionStatus("This browser is blocking progress storage. You can keep reading, but don't close this tab.");
      }
    }
  }

  function restoreProgress() {
    for (const key of [progressKey(), progressKey() + ":previous"]) {
      let saved;
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        saved = JSON.parse(raw);
      } catch { continue; }
      if (!validProgressSnapshot(saved)) continue;
      state = saved.state;
      const allTargetIds = new Set(allStages.flatMap((stage) => stage.targetLineIds));
      if (state.status === "won" && state.found.length < allTargetIds.size) {
        state.status = "playing";
        state.stageIndex = allStages.length - 1;
        state.awaitingNext = false;
        state.feedback = { kind: "neutral", text: "", lineId: null };
      }
      state.awaitingNext = Boolean(state.awaitingNext);
      if (!state.feedback || typeof state.feedback !== "object") state.feedback = { kind: "neutral", text: "", lineId: null };
      runStartedAt = Number(saved.runStartedAt) || Date.now();
      submitted = Boolean(saved.submitted);
      progressRevision = Number.isInteger(saved.revision) ? saved.revision : 0;
      progressLocked = false;
      keptLines.clear();
      if (Array.isArray(saved.keptLines)) for (const lineId of saved.keptLines) keptLines.add(lineId);
      voiceView = "whole";
      completionStatus("");
      render();
      const back = document.getElementById("back-home");
      if (back) back.hidden = state.status !== "won";
      return true;
    }
    return false;
  }

  function reset(seed, startSceneId) {
    state = initialState(seed);
    runStartedAt = Date.now();
    submitted = false;
    voiceView = "whole";
    keptLines.clear();
    const back = document.getElementById("back-home");
    if (back) back.hidden = true;
    completionStatus("");
    if (startSceneId) {
      const index = allStages.findIndex((stage) => scenes[stage.sceneIndex]?.id === startSceneId);
      if (index >= 0) state.stageIndex = index;
    }
    render();
    return clone(state);
  }

  async function keepLine(stage, lineId, button) {
    button.disabled = true;
    button.textContent = "Saving to your notes…";
    const source = stage.note;
    const form = new URLSearchParams({
      book: source.book,
      chapter: String(source.chapter),
      unit: source.unit,
      from: String(source.fromWord),
      to: String(source.toWord),
      quote: source.quote,
      body: stage.success || "A line I kept from Reading Boost.",
      tag: "observation",
    });
    try {
      const response = await fetch("/note", { method: "POST", body: form, credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        keptLines.add(lineId);
        saveProgress();
        button.disabled = true;
        button.textContent = "Kept in your Jollimo notes";
        return;
      }
      button.disabled = false;
      button.textContent = data.error || "Could not save — try again";
    } catch {
      button.disabled = false;
      button.textContent = "Could not save — try again";
    }
  }

  async function autoKeepLine(stage, lineId) {
    if (!canKeepNotes || !stage?.note || keptLines.has(lineId)) return;
    const source = stage.note;
    const row = [...document.querySelectorAll(".line-row")].find((item) => item.querySelector(".poem-line")?.dataset.lineId === lineId);
    const button = row?.querySelector(".keep-line");
    if (button) {
      button.disabled = true;
      button.textContent = "Saving to your Jollimo notes…";
    }
    const form = new URLSearchParams({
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
    try {
      const response = await fetch("/note", { method: "POST", body: form, credentials: "same-origin" });
      if (!response.ok) {
        if (button) {
          button.disabled = false;
          button.textContent = "Keep this line in my Jollimo notes";
        }
        return;
      }
      keptLines.add(lineId);
      saveProgress();
      if (button) {
        button.disabled = true;
        button.textContent = "Kept in your Jollimo notes";
      }
    } catch {
      if (button) {
        button.disabled = false;
        button.textContent = "Keep this line in my Jollimo notes";
      }
    }
  }

  function completionStatus(text) {
    let box = document.getElementById("completion-status");
    if (!box) {
      box = document.createElement("p");
      box.id = "completion-status";
      box.className = "small";
      box.setAttribute("role", "status");
      box.setAttribute("aria-live", "polite");
      const actions = document.querySelector(".actions");
      if (actions && actions.parentNode) actions.parentNode.insertBefore(box, actions.nextSibling);
      else document.getElementById("reading-panel")?.append(box);
    }
    box.hidden = !text;
    box.textContent = text || "";
    return box;
  }

  function completionRetry(text) {
    const box = completionStatus(text);
    if (!box) return;
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "ghost";
    retry.textContent = "Try saving again";
    retry.addEventListener("click", () => {
      retry.remove();
      submitCompletion();
    });
    box.append(" ", retry);
  }

  async function submitCompletion() {
    if (submitted || completionSaving) return;
    if (!location.pathname.startsWith("/games/")) return;
    completionSaving = true;
    const seconds = Math.max(1, Math.min(3600, Math.round((Date.now() - runStartedAt) / 1000)));
    const form = new URLSearchParams({
      game: content.id,
      version: String(content.version || 1),
      scenes: String(scenes.length),
      stages: String(allStages.length),
      found: String(state.found.length),
      wrong: String(state.wrongCount || 0),
      seconds: String(seconds),
      completed: "yes",
    });
    const pendingKey = `jollimo-reading-boost-pending:${content.id}`;
    try { window.localStorage.setItem(pendingKey, form.toString()); } catch {}
    try {
      const response = await fetch("/game-session", { method: "POST", body: form, credentials: "same-origin" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const reason = response.status === 401
          ? "Your game is complete, but it was not saved. Sign in, then try saving again."
          : data.error || "Your game is complete, but it was not saved. Please try saving again.";
        completionRetry(reason);
        return;
      }
      const data = await response.json().catch(() => ({}));
      submitted = true;
      saveProgress();
      try { window.localStorage.removeItem(pendingKey); } catch {}
      const back = document.getElementById("back-home");
      if (back) back.hidden = false;
      completionStatus(data.recorded === false ? "This Reading Boost is already saved for this week." : "Saved to your weekly reading.");
      if (window.parent !== window) window.parent.postMessage({ type: "jollimo-game-complete", game: content.id }, "*");
    } catch {
      completionRetry("Your game is complete, but the connection dropped before it was saved.");
    } finally {
      completionSaving = false;
    }
  }

  async function retryPendingCompletion() {
    const pendingKey = `jollimo-reading-boost-pending:${content.id}`;
    let raw = "";
    try { raw = window.localStorage.getItem(pendingKey) || ""; } catch {}
    if (!raw || submitted) return;
    const form = new URLSearchParams(raw);
    if (form.get("game") !== content.id) return;
    completionSaving = true;
    try {
      const response = await fetch("/game-session", { method: "POST", body: form, credentials: "same-origin" });
      if (!response.ok) return;
      const data = await response.json().catch(() => ({}));
      submitted = true;
      saveProgress();
      try { window.localStorage.removeItem(pendingKey); } catch {}
      const back = document.getElementById("back-home");
      if (back) back.hidden = false;
      completionStatus(data.recorded === false ? "Your Reading Boost was already saved." : "Your earlier completion is saved.");
    } catch {}
    finally { completionSaving = false; }
  }

  function initOverture() {
    const overlay = $("overture");
    if (!overlay) return;
    const params = new URLSearchParams(window.location.search);
    let seen = false;
    const overtureKey = `jollimo-reading-boost-overture:${content.id}`;
    try { seen = window.localStorage.getItem(overtureKey) === "1"; } catch {}
    const mode = params.get("overture");
    const show = mode === "1" || (mode !== "0" && !seen);
    overlay.hidden = !show;
    document.body.classList.toggle("overture-open", show);
    const enter = $("enter-play");
    if (enter) {
      enter.addEventListener("click", () => {
        overlay.hidden = true;
        document.body.classList.remove("overture-open");
        try { window.localStorage.setItem(overtureKey, "1"); } catch {}
        window.scrollTo(0, 0);
      });
    }
  }

  function wireSheet() {
    const toggle = $("sheet-toggle");
    const panel = $("reading-panel");
    if (!toggle || !panel) return;
    toggle.addEventListener("click", () => {
      const collapsed = panel.classList.toggle("sheet-collapsed");
      toggle.setAttribute("aria-expanded", String(!collapsed));
    });
  }

  window.__GA__ = {
    version: 1,
    reset,
    state: () => clone(state),
    status: () => state.status,
    legalActions: () => legalActions().map(clone),
    step,
    progress: () => (totals ? state.found.length / totals : 0),
    snapshot: () => clone(state),
    restore(snapshot) {
      state = clone(snapshot);
      render();
    },
    actionTags: () => [],
    phase: () => (state.status === "won" ? "reflect" : currentStage()?.id || "reflect"),
  };

  window.addEventListener("storage", (event) => {
    if (event.key !== progressKey() || !event.newValue) return;
    try {
      const incoming = JSON.parse(event.newValue);
      if (incoming?.schema === 1 && incoming.state?.poemId === content.id && Number(incoming.revision) > progressRevision) {
        progressLocked = true;
        completionStatus("Progress was updated in another tab. Refresh this tab to continue from the newer save.");
      }
    } catch {}
  });

  const params = new URLSearchParams(window.location.search);
  const restored = restoreProgress();
  if (!restored) reset(Number(params.get("seed")) || 1, params.get("scene") || undefined);
  wireSheet();
  initOverture();
  retryPendingCompletion();
  window.__GA_READY__ = true;
})();
