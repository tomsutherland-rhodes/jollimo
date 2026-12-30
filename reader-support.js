/* Jollimo reader support layer: class-field sheet, display/focus, pre-read,
   browser read-aloud, and local comprehension checkpoints. No text rewriting. */
(() => {
  const reading = document.querySelector(".reading-body");
  if (!reading) return;
  const readerMain = document.querySelector(".reader-main");
  const topNav = document.querySelector(".reader-top-nav");
  const margin = document.querySelector(".margin-notes");
  const commentary = document.getElementById("commentary-panel");
  const compose = document.getElementById("local-note-form");
  const data = reading.dataset;

  /* A visible way into the print edition. The edition itself has the
     Print / Save as PDF button; this is the reader's entry point. */
  if (topNav && data.book && data.chapter) {
    const printLink = document.createElement("a");
    printLink.href = `/print-edition?book=${encodeURIComponent(data.book)}&unit=${encodeURIComponent(data.chapter)}`;
    printLink.textContent = "Print";
    printLink.className = "reader-print-link";
    printLink.setAttribute("aria-label", "Print or save this chapter as a PDF");
    topNav.insertBefore(printLink, topNav.lastElementChild);
  }

  const storage = {
    get(key, fallback) { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
  };

  /* Keep the composer at the top of the shared field. */
  if (commentary && compose) {
    const rule = commentary.querySelector(".commentary-rule");
    commentary.insertBefore(compose, rule ? rule.nextSibling : commentary.firstChild);
  }

  /* ---------- mobile class-field sheet ---------- */
  if (margin) {
    const h2 = margin.querySelector("h2");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "field-sheet-close";
    close.dataset.fieldClose = "";
    close.setAttribute("aria-label", "Close shared field");
    close.textContent = "×";
    h2?.append(close);

    const count = document.createElement("span");
    count.className = "field-fab-count";
    count.textContent = document.querySelector("#commentary-tab span")?.textContent || "0";
    const fab = document.createElement("button");
    fab.type = "button";
    fab.className = "field-fab";
    fab.dataset.fieldFab = "";
    fab.setAttribute("aria-expanded", "false");
    fab.append(document.createTextNode("Shared"), count);
    const scrim = document.createElement("div");
    scrim.className = "field-sheet-scrim";
    scrim.dataset.fieldClose = "";
    scrim.hidden = true;
    document.body.append(fab, scrim);

    const setOpen = (open) => {
      margin.classList.toggle("field-open", open);
      scrim.hidden = !open;
      fab.setAttribute("aria-expanded", open ? "true" : "false");
      document.body.classList.toggle("field-sheet-open", open);
      if (open) margin.querySelector("#commentary-panel")?.scrollIntoView({ block: "start" });
    };
    fab.addEventListener("click", () => setOpen(!margin.classList.contains("field-open")));
    for (const closer of [close, scrim]) closer.addEventListener("click", () => setOpen(false));
    document.addEventListener("keydown", (event) => { if (event.key === "Escape") setOpen(false); });
  }

  /* ---------- display and focus controls ---------- */
  const settingsKey = "jollimo.reader.settings.v2";
  const defaults = { font: "serif", size: "19", line: "1.8", width: "none", focus: false, rate: "1" };
  const previous = storage.get("jollimo.reader.settings.v1", null);
  const saved = storage.get(settingsKey, null);
  const stored = { ...defaults, ...(previous && typeof previous === "object" ? { ...previous, width: "none" } : {}), ...(saved && typeof saved === "object" ? saved : {}) };
  let settings = stored;

  const settingsButton = document.createElement("button");
  settingsButton.type = "button";
  settingsButton.className = "reader-support-toggle";
  settingsButton.textContent = "Aa";
  settingsButton.title = "Reading settings";
  settingsButton.setAttribute("aria-label", "Reading settings");
  settingsButton.setAttribute("aria-expanded", "false");

  const panel = document.createElement("section");
  panel.className = "reader-settings";
  panel.hidden = true;
  panel.innerHTML = `
    <div class="reader-settings-head"><p class="eyebrow">reading settings</p><button type="button" class="reader-settings-close" data-settings-close aria-label="Close reading settings">×</button></div>
    <label>Typeface<select data-setting="font"><option value="serif">Literary serif</option><option value="sans">Clean sans</option><option value="dyslexic">Dyslexia-friendly sans</option></select></label>
    <label>Text size<input type="range" min="16" max="24" step="1" data-setting="size"></label>
    <label>Line spacing<select data-setting="line"><option value="1.6">Tight</option><option value="1.8">Comfortable</option><option value="2.1">Wide</option></select></label>
    <label>Line width<select data-setting="width"><option value="none">Full width</option><option value="620">Narrow</option><option value="720">Standard</option><option value="820">Wide</option></select></label>
    <label class="reader-settings-check"><input type="checkbox" data-setting="focus"> Focus mode: dim everything except the paragraph I am reading</label>
    <label>Read-aloud speed<select data-setting="rate"><option value="0.8">Slow</option><option value="1">Normal</option><option value="1.2">Brisk</option></select></label>
    <p class="reader-access-note">Read-aloud is an access tool, not a comprehension intervention.</p>
    <button type="button" class="reader-settings-reset" data-settings-reset>Reset to default</button>`;
  document.body.append(panel);

  if (topNav) topNav.append(settingsButton);

  const controls = Object.fromEntries([...panel.querySelectorAll("[data-setting]")].map((input) => [input.dataset.setting, input]));
  const paint = () => {
    for (const [key, input] of Object.entries(controls)) {
      if (input.type === "checkbox") input.checked = Boolean(settings[key]);
      else input.value = String(settings[key]);
    }
    reading.dataset.readerFont = settings.font;
    reading.style.setProperty("--reader-font-size", `${settings.size}px`);
    reading.style.setProperty("--reader-line-height", settings.line);
    if (readerMain) readerMain.style.setProperty("--reader-column", settings.width === "none" ? "none" : `${settings.width}px`);
    document.body.classList.toggle("reader-focus-on", Boolean(settings.focus));
    if (settings.focus) {
      const active = reading.querySelector("p.paragraph.reader-focus-active, p.stanza.reader-focus-active") || reading.querySelector("p.paragraph, p.stanza");
      if (active) setFocusParagraph(active);
    } else {
      reading.querySelectorAll(".reader-focus-active").forEach((block) => block.classList.remove("reader-focus-active"));
    }
  };
  const savePaint = () => { storage.set(settingsKey, settings); paint(); };
  const setFocusParagraph = (paragraph) => {
    reading.querySelectorAll(".reader-focus-active").forEach((block) => block.classList.remove("reader-focus-active"));
    paragraph?.classList.add("reader-focus-active");
  };
  for (const [key, input] of Object.entries(controls)) {
    input.addEventListener(input.type === "range" ? "input" : "change", () => {
      settings[key] = input.type === "checkbox" ? input.checked : input.value;
      savePaint();
    });
  }
  panel.querySelector("[data-settings-close]")?.addEventListener("click", () => closeSettings());
  panel.querySelector("[data-settings-reset]")?.addEventListener("click", () => {
    settings = { ...defaults }; savePaint();
  });
  const closeSettings = () => {
    const hadFocus = panel.contains(document.activeElement);
    panel.hidden = true;
    settingsButton.setAttribute("aria-expanded", "false");
    if (hadFocus) settingsButton.focus();
  };
  settingsButton.addEventListener("click", (event) => {
    event.stopPropagation();
    panel.hidden = !panel.hidden;
    settingsButton.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
    if (!panel.hidden) panel.querySelector("[data-setting]")?.focus();
  });
  panel.addEventListener("click", (event) => event.stopPropagation());
  document.addEventListener("click", () => { if (!panel.hidden) closeSettings(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !panel.hidden) closeSettings(); });
  reading.addEventListener("click", (event) => {
    if (!settings.focus) return;
    const paragraph = event.target.closest("p.paragraph, p.stanza");
    if (paragraph) setFocusParagraph(paragraph);
  });

  /* ---------- pre-read vocabulary + pronunciation ---------- */
  const cleanWord = (value) => String(value || "").normalize("NFKC").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, "").replace(/\s+/g, " ").trim();
  let wordPlayer = null;
  const speakWord = (value) => {
    const word = cleanWord(value);
    if (!word) return;
    window.speechSynthesis?.cancel();
    if (wordPlayer) { wordPlayer.pause(); wordPlayer.currentTime = 0; }
    const fallback = () => {
      if (!window.speechSynthesis) return;
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.rate = Number(settings.rate) || 1;
      utterance.lang = "en";
      window.speechSynthesis.speak(utterance);
    };
    if (typeof window.Audio !== "function") { fallback(); return; }
    fetch(`/listen-word?word=${encodeURIComponent(word)}`, { credentials: "same-origin", cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        if (payload?.state !== "ready" || !payload.url) { fallback(); return; }
        wordPlayer ||= new Audio();
        wordPlayer.src = payload.url;
        wordPlayer.play().catch(fallback);
      })
      .catch(fallback);
  };

  const preRead = document.createElement("section");
  preRead.className = "pre-read-vocab";
  preRead.id = "pre-read-vocab";
  preRead.hidden = true;
  const meta = readerMain?.querySelector(".reader-meta");
  if (meta) meta.after(preRead); else readerMain?.prepend(preRead);

  const refreshPreRead = () => {
    const cards = [...document.querySelectorAll("#definition-list .definition-card")];
    const seen = new Set();
    const words = [];
    for (const card of cards) {
      if (card.dataset.language && card.dataset.language !== "en") continue;
      const word = cleanWord(card.querySelector(".definition-word")?.textContent?.trim());
      const body = card.querySelector(".definition-body")?.textContent?.trim();
      if (!word || !body || /\s/.test(word) || seen.has(word.toLowerCase())) continue;
      seen.add(word.toLowerCase());
      words.push({ word, body });
      if (words.length >= 4) break;
    }
    if (!words.length) { preRead.hidden = true; return; }
    preRead.replaceChildren();
    const head = document.createElement("div");
    head.className = "pre-read-head";
    head.innerHTML = `<p class="eyebrow">before you read</p><h2>Words to carry in.</h2><p class="small">Four words from this text. Tap the speaker to hear one.</p>`;
    const list = document.createElement("ul");
    for (const item of words) {
      const li = document.createElement("li");
      const word = document.createElement("strong");
      word.textContent = item.word;
      const body = document.createElement("span");
      body.textContent = item.body;
      li.append(word, body);
      if (window.speechSynthesis) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "word-pronounce";
        button.setAttribute("aria-label", `Hear ${item.word}`);
        button.textContent = "🔊";
        button.addEventListener("click", () => speakWord(item.word));
        li.append(button);
      }
      list.append(li);
    }
    preRead.append(head, list);
    preRead.hidden = false;
  };
  const definitionList = document.getElementById("definition-list");
  if (definitionList) {
    new MutationObserver(refreshPreRead).observe(definitionList, { childList: true, subtree: true });
    refreshPreRead();
  }

  /* ---------- bm_lewis read-aloud, with browser fallback ---------- */
  const synth = window.speechSynthesis;
  const audioSupported = typeof window.Audio === "function";
  const listenButton = document.createElement("button");
  listenButton.type = "button";
  listenButton.className = "reader-support-toggle reader-listen-toggle";
  listenButton.hidden = !synth && !audioSupported;
  listenButton.textContent = "Listen";
  listenButton.setAttribute("aria-pressed", "false");
  if (topNav) topNav.append(listenButton);

  const listenBar = document.createElement("div");
  listenBar.className = "reader-listen-bar";
  listenBar.hidden = true;
  listenBar.innerHTML = `<span class="reader-listen-state">Read-aloud</span><span class="reader-listen-note">Access tool, not a comprehension intervention.</span><button type="button" data-listen-stop>Stop</button>`;
  readerMain?.prepend(listenBar);

  const audioPlayer = new Audio();
  audioPlayer.preload = "auto";
  audioPlayer.hidden = true;
  audioPlayer.className = "reader-audio-engine";
  listenBar.append(audioPlayer);

  let listen = { state: "idle", segments: [], index: 0, current: null, mode: "none", audio: null, retry: null };
  let listenAbort = null;
  const listenState = listenBar.querySelector(".reader-listen-state");
  const clearRetry = () => { if (listen.retry) clearTimeout(listen.retry); listen.retry = null; };

  const browserSegments = () => [...reading.querySelectorAll("p.paragraph, p.stanza")].map((element) => {
    const clone = element.cloneNode(true);
    clone.querySelectorAll(".interlinear-gloss, .glossed, .reader-checkpoint").forEach((node) => node.remove());
    return { element, text: clone.textContent.replace(/\s+/g, " ").trim() };
  }).filter((segment) => segment.text.length > 1);

  const stopListen = (message = "Read-aloud stopped.") => {
    clearRetry();
    if (listenAbort) { listenAbort.abort(); listenAbort = null; }
    if (synth) synth.cancel();
    if (listen.audio) { listen.audio.pause(); listen.audio.removeAttribute("src"); listen.audio.load(); }
    listen.current?.classList.remove("reader-listening");
    listen = { state: "idle", segments: [], index: 0, current: null, mode: "none", audio: null, retry: null };
    listenButton.textContent = "Listen";
    listenButton.setAttribute("aria-pressed", "false");
    listenBar.hidden = true;
    if (message) listenState.textContent = message;
  };

  const markCurrent = (segment) => {
    listen.current?.classList.remove("reader-listening");
    listen.current = segment.element;
    listen.current?.classList.add("reader-listening");
  };

  const speakNext = () => {
    if (listen.state !== "playing" || listen.mode !== "speech") return;
    if (listen.index >= listen.segments.length) { stopListen("Finished."); return; }
    const segment = listen.segments[listen.index];
    markCurrent(segment);
    const utterance = new SpeechSynthesisUtterance(segment.text);
    utterance.rate = Number(settings.rate) || 1;
    utterance.lang = "en";
    utterance.onend = () => { listen.index += 1; speakNext(); };
    utterance.onerror = () => stopListen("Read-aloud stopped.");
    synth.speak(utterance);
  };

  const startSpeech = (message = "Using the browser voice.") => {
    if (listen.state === "idle") return;
    if (!synth) { stopListen("No voice is available on this device."); return; }
    const segments = browserSegments();
    if (!segments.length) { stopListen("Nothing to read here."); return; }
    synth.cancel();
    listen = { state: "playing", segments, index: 0, current: null, mode: "speech", audio: null, retry: null };
    listenState.textContent = message;
    listenButton.textContent = "Pause";
    listenButton.setAttribute("aria-pressed", "true");
    listenBar.hidden = false;
    speakNext();
  };

  const playNextAudio = () => {
    if (listen.state !== "playing" || listen.mode !== "audio") return;
    if (listen.index >= listen.segments.length) { stopListen("Finished."); return; }
    const segment = listen.segments[listen.index];
    markCurrent(segment);
    const audio = audioPlayer;
    listen.audio = audio;
    audio.src = segment.audio;
    audio.playbackRate = Math.max(0.6, Math.min(1.6, Number(settings.rate) || 1));
    audio.onended = () => { listen.index += 1; playNextAudio(); };
    audio.onerror = () => { if (listen.state === "playing") startSpeech("Audio unavailable. Using the browser voice."); };
    audio.play().catch(() => { if (listen.state === "playing") startSpeech("Audio unavailable. Using the browser voice."); });
  };

  const startAudio = async () => {
    if (listen.state !== "preparing") return;
    const controller = new AbortController();
    listenAbort = controller;
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(`/listen?book=${encodeURIComponent(data.book)}&chapter=${encodeURIComponent(data.chapter)}`, {
        credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" }, signal: controller.signal,
      });
      if (!response.ok && response.status !== 202) throw new Error("listen unavailable");
      const payload = await response.json();
      // Cancel may have been pressed while the request was in flight; never
      // resurrect playback or overwrite the stopped state.
      if (listen.state !== "preparing" || controller.signal.aborted) return;
      // The worker queues on first request. Do not hold the reader in a
      // "preparing" loop: browser speech works now; cached audio can be used
      // on the next Listen press.
      if (response.status === 202 || payload.state === "preparing") {
        listen.retries = (listen.retries || 0) + 1;
        if (listen.retries >= 8) {
          startSpeech("bm_lewis is taking too long. Using the browser voice.");
          return;
        }
        listenState.textContent = "Preparing bm_lewis for this chapter…";
        listenButton.textContent = "Cancel";
        clearRetry();
        listen.retry = setTimeout(startAudio, 3000);
        return;
      }
      if (!Array.isArray(payload.paragraphs) || !payload.paragraphs.length) throw new Error("empty audio");
      const elements = [...reading.querySelectorAll("p.paragraph, p.stanza")];
      const segments = payload.paragraphs.map((paragraph, index) => ({
        element: elements[index] || elements[elements.length - 1],
        audio: paragraph.url,
        text: paragraph.text || "",
      })).filter((segment) => segment.element && segment.audio);
      if (!segments.length) throw new Error("no audio segments");
      listen = { state: "playing", segments, index: 0, current: null, mode: "audio", audio: null, retry: null };
      listenState.textContent = "Reading aloud · bm_lewis";
      listenButton.textContent = "Pause";
      listenButton.setAttribute("aria-pressed", "true");
      listenBar.hidden = false;
      playNextAudio();
    } catch {
      // Cancelling aborts the fetch; only a still-preparing request falls back.
      if (!controller.signal.aborted && listenAbort === controller && listen.state === "preparing") startSpeech("bm_lewis is unavailable. Using the browser voice.");
    } finally {
      clearTimeout(timer);
      if (listenAbort === controller) listenAbort = null;
    }
  };

  const startListen = () => {
    const segments = browserSegments();
    if (!segments.length) return;
    clearRetry();
    listen = { state: "preparing", segments, index: 0, current: null, mode: "none", audio: null, retry: null, retries: 0 };
    listenBar.hidden = false;
    listenState.textContent = "Preparing bm_lewis for this chapter…";
    listenButton.textContent = "Cancel";
    listenButton.setAttribute("aria-pressed", "true");
    startAudio();
  };

  listenButton.addEventListener("click", () => {
    if (listen.state === "idle") startListen();
    else if (listen.state === "preparing") stopListen();
    else if (listen.state === "playing") {
      listen.audio?.pause();
      synth?.pause();
      listen.state = "paused";
      listenButton.textContent = "Resume";
    } else if (listen.state === "paused") {
      listen.state = "playing";
      listenButton.textContent = "Pause";
      if (listen.mode === "audio") listen.audio?.play().catch(() => startSpeech());
      else synth?.resume();
    }
  });
  listenBar.querySelector("[data-listen-stop]")?.addEventListener("click", () => stopListen());


  /* ---------- local comprehension checkpoints ---------- */
  const prompts = data.genre === "poetry" ? [
    "Summarise this poem in one sentence.",
    "What question do you want to carry into the next poem?",
    "Which image or line is still with you?",
    "What do you think the poem is holding together?",
  ] : [
    "Summarise this chapter in one sentence.",
    "What question do you want to carry into the next chapter?",
    "What do you think happens next?",
    "Which line from this chapter is still with you?",
  ];
  const blocks = [...reading.querySelectorAll(":scope > p.paragraph, :scope > p.stanza")];
  // One checkpoint at the end of the unit. It is collapsed, so it never
  // interrupts the reading flow; the reader chooses when to open it.
  const mountCheckpoint = async () => {
    let scope = "";
    try {
      const me = typeof window.__jollimoMe === "function" ? await window.__jollimoMe() : null;
      scope = String(me?.id || me?.code || "");
    } catch {}
    if (!scope) scope = "anon";
    const last = blocks[blocks.length - 1];
    const key = `jollimo.checkpoint.${scope}.${data.book}.${data.chapter}.${blocks.length - 1}`;
    const prompt = prompts[Number(data.chapter) % prompts.length] || prompts[0];
    const section = document.createElement("section");
    section.className = "reading-checkpoint";
    section.dataset.checkpoint = key;
    section.innerHTML = `<details><summary><span class="eyebrow">checkpoint</span><span>Pause at the end</span></summary><p class="reader-checkpoint-prompt">${prompt}</p><textarea rows="2" maxlength="400" placeholder="A few words are enough." aria-label="${prompt}"></textarea><div><button type="button" data-checkpoint-save>Save checkpoint</button><span data-checkpoint-status></span></div></details>`;
    const textarea = section.querySelector("textarea");
    textarea.value = storage.get(key, "");
    const status = section.querySelector("[data-checkpoint-status]");
    const saveButton = section.querySelector("[data-checkpoint-save]");
    saveButton.addEventListener("click", async () => {
      const body = textarea.value.trim();
      storage.set(key, textarea.value);
      if (!body) { status.textContent = "Write a few words first."; return; }
      saveButton.disabled = true;
      status.textContent = "Saving…";
      try {
        const response = await fetch("/checkpoint-save", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            book: data.book,
            chapter: data.chapter,
            unit: [data.book, data.chapter, data.unit].join("::"),
            key,
            prompt,
            body,
          }).toString(),
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && result.ok) {
          status.textContent = "Saved for teacher review.";
        } else {
          status.textContent = response.status === 401 ? "Saved on this device. Sign in to share." : (result.error || "Saved on this device.");
        }
      } catch {
        status.textContent = "Saved on this device. Connection unavailable.";
      } finally {
        saveButton.disabled = false;
      }
    });
    last.after(section);
  };
  if (blocks.length) mountCheckpoint().catch(() => {});

  paint();
})();
