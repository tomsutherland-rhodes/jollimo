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
  const voiceCounts = (() => {
    const counts = new Map();
    for (const scene of scenes) {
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
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  })();
  let state;
  let runStartedAt = Date.now();
  let submitted = false;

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
      feedback: { kind: "neutral", text: "" },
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
        state.feedback = { kind: "neutral", text: "Take a breath. The line can wait." };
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
        state.feedback = { kind: "success", text: `All ${totals} lines found. Your evidence stays on the page.` };
      } else {
        state.stageIndex += 1;
        state.awaitingNext = false;
        state.feedback = { kind: "neutral", text: "" };
      }
      render();
      if (state.status === "won") {
        submitCompletion();
        window.setTimeout(() => window.scrollTo(0, 0), 50);
      } else if (currentSceneIndex() !== previousScene) {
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
      if (stageDone) state.awaitingNext = true;
      state.feedback = { kind: "success", text: stage.success || "Annotation placed." };
    } else {
      state.wrongCount += 1;
      state.feedback = {
        kind: "hint",
        text: stage.hint || "Not that line. Try another line.",
      };
    }
    render();
    return clone(state);
  }

  function render() {
    const stage = currentStage();
    const scene = currentScene();
    const sceneIndex = currentSceneIndex();
    const legal = legalActions();
    const legalIds = new Set(legal.map((action) => action.id));

    document.title = ["Reading Boost", content.title, scene?.label].filter(Boolean).join(" — ");
    $("poem-title").textContent = content.title;
    $("poem-author").textContent = [content.author, scene?.label].filter(Boolean).join(" · ");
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
      const button = document.createElement("button");
      button.type = "button";
      button.className = "poem-line";
      const foundEntry = state.found.find((entry) => entry.lineId === line.id);
      if (foundEntry) button.classList.add("found");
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
      linesRoot.append(button);
    }

    if (stage && state.status === "playing") {
      const stageFound = stage.targetLineIds.filter((lineId) => isFound(lineId)).length;
      $("stage-count").textContent = `${scene?.short || "Scene"} · Stage ${state.stageIndex + 1} of ${allStages.length} · ${stageFound} of ${stage.targetLineIds.length} found`;
      $("stage-prompt").textContent = stage.prompt;
      $("stage-help").textContent = state.awaitingNext
        ? "You found the line. Read the result, then continue."
        : "Select a line to place the annotation.";
    } else {
      $("stage-count").textContent = "Reflection";
      $("stage-prompt").textContent = "You made a reading.";
      $("stage-help").textContent = "There is no score. Keep the evidence you found.";
    }

    const feedback = $("feedback");
    feedback.className = "feedback" + (state.feedback.kind && state.feedback.kind !== "neutral" ? ` ${state.feedback.kind}` : "");
    feedback.textContent = state.feedback.text || "";

    const foundRoot = $("found-list");
    foundRoot.replaceChildren();
    for (const entry of state.found.filter((entry) => lineSceneById.get(entry.lineId) === sceneIndex)) {
      const chip = document.createElement("span");
      chip.className = "found-chip";
      chip.textContent = `${entry.label} · ${linesById.get(entry.lineId)?.text || ""}`;
      foundRoot.append(chip);
    }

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
    const won = state.status === "won";
    reflection.hidden = !won;
    reflectionText.textContent = content.reflection || "";
    const readingPanel = document.querySelector(".reading-panel");
    if (readingPanel) readingPanel.classList.toggle("won", won);
    const progressFill = $("progress-fill");
    if (progressFill) progressFill.style.width = `${totals ? Math.round((state.found.length / totals) * 100) : 0}%`;
    const progress = $("progress");
    if (progress) {
      progress.setAttribute("aria-valuemax", String(totals));
      progress.setAttribute("aria-valuenow", String(state.found.length));
    }
    const voiceMap = $("voice-map");
    const voiceBars = $("voice-bars");
    if (voiceMap && voiceBars) {
      const showVoices = won && voiceCounts.length > 0;
      voiceMap.hidden = !showVoices;
      voiceBars.replaceChildren();
      if (showVoices) {
        const max = Math.max(...voiceCounts.map(([, count]) => count));
        for (const [speaker, count] of voiceCounts) {
          const row = document.createElement("div");
          row.className = `voice-row${count <= 2 ? " quiet" : ""}`;
          const name = document.createElement("span");
          name.className = "voice-name";
          name.textContent = speaker;
          const bar = document.createElement("span");
          bar.className = "voice-bar";
          const fill = document.createElement("span");
          fill.className = "voice-bar-fill";
          fill.style.width = `${max ? (count / max) * 100 : 0}%`;
          bar.append(fill);
          const value = document.createElement("span");
          value.className = "voice-count";
          value.textContent = String(count);
          row.append(name, bar, value);
          voiceBars.append(row);
        }
      }
    }
    const restart = $("restart-button");
    restart.hidden = !won;
    restart.onclick = won ? () => {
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
  }

  function reset(seed, startSceneId) {
    state = initialState(seed);
    runStartedAt = Date.now();
    submitted = false;
    const back = document.getElementById("back-home");
    if (back) back.hidden = true;
    if (startSceneId) {
      const index = allStages.findIndex((stage) => scenes[stage.sceneIndex]?.id === startSceneId);
      if (index >= 0) state.stageIndex = index;
    }
    render();
    return clone(state);
  }

  function submitCompletion() {
    if (submitted) return;
    submitted = true;
    if (!location.pathname.startsWith("/games/")) return;
    const seconds = Math.max(1, Math.min(3600, Math.round((Date.now() - runStartedAt) / 1000)));
    const form = new URLSearchParams({
      game: content.id,
      scenes: String(scenes.length),
      stages: String(allStages.length),
      found: String(state.found.length),
      seconds: String(seconds),
      completed: "yes",
    });
    fetch("/game-session", { method: "POST", body: form, credentials: "same-origin" })
      .then((response) => {
        if (response.ok && window.parent !== window) {
          window.parent.postMessage({ type: "jollimo-game-complete", game: content.id }, "*");
        }
        if (response.ok) {
          const back = document.getElementById("back-home");
          if (back) back.hidden = false;
        }
      })
      .catch(() => {});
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

  const params = new URLSearchParams(window.location.search);
  reset(Number(params.get("seed")) || 1, params.get("scene") || undefined);
  window.__GA_READY__ = true;
})();
