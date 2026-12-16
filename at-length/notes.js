// THE NOTE GESTURE, MODELLED ON THE GAME'S: TAP A SENTENCE TO ANCHOR IT, THEN SAY WHAT YOU NOTICE.
//
// The game's own words, from its note form: "tap a sentence to anchor it · then name what you notice", with technique tags
// and a quote ("no sentence anchored — an observation still counts"). This is an independent implementation of that
// interaction; none of the game's code is copied, and nothing here touches its files.
//
// Anchors are SENTENCE word-spans - not paragraphs, which are an inference in this text - and every note is the reader's:
// stored in this browser, deletable, and exported only on purpose.

(() => {
  const text = document.querySelector(".text");
  if (!text) return;

  const unit = text.dataset.unit;
  const slug = text.dataset.book || text.dataset.slug; // data-slug is the page file, data-book is the book
  const chapter = text.dataset.chapter || "1";

  // Notes save immediately; the model review publishes them to the club when it passes.
  const PENDING_REVIEW_KEY = "jollimo.pendingNoteReviews";
  const readPendingReviews = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(PENDING_REVIEW_KEY) || "[]");
      return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.id === "string" && item.id) : [];
    } catch {
      return [];
    }
  };
  const writePendingReviews = (items) => {
    try {
      localStorage.setItem(PENDING_REVIEW_KEY, JSON.stringify(items));
    } catch {}
  };
  const queuePendingReview = (id) => {
    if (!id) return;
    const items = readPendingReviews();
    if (!items.some((item) => item.id === id)) {
      items.push({ id, path: location.pathname });
      writePendingReviews(items);
    }
  };
  let reviewProcessing = false;
  const flushPendingReviews = async () => {
    if (reviewProcessing) return;
    const items = readPendingReviews();
    if (!items.length) return;
    reviewProcessing = true;
    try {
      for (const item of [...items]) {
        let response;
        try {
          response = await fetch("/note-review", {
            method: "POST",
            body: new URLSearchParams({ note: item.id }),
            credentials: "same-origin",
            keepalive: true,
          });
        } catch {
          continue;
        }
        if (response.status === 401) continue;
        if (!response.ok) {
          if (response.status < 500) writePendingReviews(readPendingReviews().filter((entry) => entry.id !== item.id));
          continue;
        }
        writePendingReviews(readPendingReviews().filter((entry) => entry.id !== item.id));
      }
    } finally {
      reviewProcessing = false;
    }
  };
  window.setTimeout(flushPendingReviews, 0);

  // SIGNED IN? Then notes live on the door and follow the reader to any device. Signed out, they stay in this browser.
  const API = {
    server: false,
    async detect() {
      try {
        const response = await fetch("/me", { credentials: "same-origin" });
        const body = await response.json();
        this.server = response.ok && (body.role === "pupil" || body.role === "teacher");
      } catch {
        this.server = false;
      }
      return this.server;
    },
    async list() {
      if (!this.server) return [];
      const query = `/notes?book=${encodeURIComponent(slug)}&chapter=${encodeURIComponent(chapter)}&unit=${encodeURIComponent(unit)}`;
      const response = await fetch(query, { credentials: "same-origin" });
      if (!response.ok) return [];
      const body = await response.json();
      return body.notes || [];
    },
    async put(note) {
      if (!this.server) return { ok: true, offline: true };
      const form = new URLSearchParams();
      form.set("book", slug);
      form.set("chapter", chapter);
      form.set("unit", unit);
      form.set("from", String(note.from));
      form.set("to", String(note.to));
      form.set("quote", note.quote || "");
      form.set("body", note.body || "");
      form.set("tag", note.tag || "observation");
      form.set("shared", "yes");
      form.set("pasted", String(note.pasted || 0));
      const send = async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
          return await fetch("/note", { method: "POST", body: form, credentials: "same-origin", signal: controller.signal });
        } finally {
          clearTimeout(timer);
        }
      };
      let response = null;
      try { response = await send(); } catch {}
      // One retry for a dropped connection or a transient edge/function failure. The
      // note is idempotent by unit + selection, so this cannot create a second note.
      if (!response || [500, 502, 503, 504].includes(response.status)) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        try { response = await send(); } catch {}
      }
      let id = "";
      if (response && response.ok) {
        try { id = String((await response.json()).id || ""); } catch {}
        if (id) {
          queuePendingReview(id);
          window.setTimeout(flushPendingReviews, 0);
        }
      }
      return { ok: Boolean(response && response.ok), status: response ? response.status : 0, timedOut: !response, id };
    },
    async drop(id) {
      if (!this.server) return { ok: true, offline: true };
      const response = await fetch(`/note?id=${encodeURIComponent(id)}`, { method: "DELETE", credentials: "same-origin" }).catch(() => null);
      return { ok: Boolean(response && response.ok), status: response ? response.status : 0 };
    },
  };
  // POETRY IS NOT PROSE WITH LINE BREAKS. Each genre has its own vocabulary, its own question, and its own idea of
  // what an observation is: a poem is noticed in its lines and turns, a play in its speech and silences.

  // plain-English glosses for the chips: ESL readers should not have to know the term to use it
  const TAG_GLOSS = {
    observation: "something you see in the text",
    imagery: "a picture the words make",
    narration: "who tells the story",
    character: "a person in the story",
    structure: "the order of the text",
    setting: "where and when it happens",
    line: "one line of the poem",
    enjambment: "the sentence goes past the end of the line",
    rhythm: "the beat of the line",
    rhyme: "words that end with the same sound",
    sound: "how it sounds, including silence",
    image: "a picture the words make",
    diction: "the choice of words",
    turn: "where the line or exchange changes direction",
    speech: "what one person says",
    stage: "what happens on the stage",
    irony: "the opposite of what the words say",
    soliloquy: "a speech made alone on stage",
    pace: "how fast the scene moves",
    silence: "a pause, or no speech",
    action: "what someone does, not what they feel",
    want: "what they are trying to get",
    tactic: "how they try to get it",
    subtext: "what they mean but do not say",
    power: "who has it, who loses it",
    staging: "blocking, props, the space",
    address: "aside, soliloquy, speaking to the audience",
  };

  const GENRES = {
    prose: {
      question: "What do you notice in this sentence?",
      tags: ["observation", "imagery", "narration", "character", "structure", "setting"],
    },
    poetry: {
      question: "What do you notice in these lines?",
      tags: ["line", "enjambment", "rhythm", "rhyme", "sound", "image", "diction", "turn"],
    },
    drama: {
      question: "What is this exchange doing?",
      tags: ["action", "want", "tactic", "subtext", "power", "staging", "sound", "address", "turn"],
    },
  };
  // units.json calls a play a "play"; the engine calls that vocabulary "drama"
  const RAW = String(text.dataset.genre || "").toLowerCase();
  const GENRE = RAW === "play" || RAW === "drama" ? "drama" : RAW === "poetry" ? "poetry" : "prose";
  const TAGS = GENRES[GENRE].tags;

  // ---------- storage ----------
  const ready = API.detect();
  ready.then(() => { window.__jollimoServer = API.server; }).catch(() => {});
  const open = () =>
    new Promise((resolve, reject) => {
      const request = indexedDB.open("jollimo-notes", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("notes", { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  const tx = async (mode, run) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const request = run(db.transaction("notes", mode).objectStore("notes"));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  };
  let noteCache = []; // the notes for this unit, held so a tap never waits on the network

  const allNotes = async () => {
    await ready;
    if (API.server) return API.list();
    return ((await tx("readonly", (store) => store.getAll())) || []).filter((n) => n.unit === unit);
  };
  const putNote = async (note) => {
    await ready;
    if (API.server) return API.put(note);
    await tx("readwrite", (store) => store.put(note));
    return { ok: true };
  };
  const dropNote = async (id) => {
    await ready;
    if (API.server) return API.drop(id);
    await tx("readwrite", (store) => store.delete(id));
    return { ok: true };
  };

  // ---------- sentences ----------
  // A sentence is a run of words ending at a terminal mark. The marks are punctuation inside the word itself, so no
  // separate tokenisation is needed and nothing is invented.
  // a word's text without its gloss: the annotation is not part of the sentence
  const plain = (wordElement) => {
    const clone = wordElement.cloneNode(true);
    clone.querySelectorAll("rt, rp").forEach((node) => node.remove());
    return clone.textContent.trim();
  };

  const words = () => Array.from(text.querySelectorAll(".w"));
  // POETRY: the line is the unit. A poem's line break is the poem's punctuation, and terminal punctuation is
  // frequently absent — "Winter Afternoons—" ends a line and no full stop ever arrives.
  const sentenceOf = (wordElement) => {
    const all = words();
    const index = all.indexOf(wordElement);
    if (index === -1) return null;
    let first = index;
    while (first > 0 && !/[.!?]["'”’)]?$/.test(plain(all[first - 1]))) first -= 1;
    let last = index;
    while (last < all.length - 1 && !/[.!?]["'”’)]?$/.test(plain(all[last]))) last += 1;
    return { start: first, end: last, from: Number(all[first].dataset.i), to: Number(all[last].dataset.i) };
  };

  // is there a real line break between this word and the one before it? text nodes are skipped; only a <br> counts
  // is there a real line break between this word and the one before it? whitespace text nodes are skipped.
  const breakBefore = (element) => {
    let node = element.previousSibling;
    while (node) {
      if (node.nodeType === 3) { node = node.previousSibling; continue; }
      if (node.nodeName === "BR") return true;
      if (node.nodeType === 1) return false;
      node = node.previousSibling;
    }
    return false;
  };
  // the last word of the line this word is on — where a note about that line belongs
  const lineEndOf = (wordElement) => {
    const all = words();
    const index = all.indexOf(wordElement);
    if (index === -1) return wordElement;
    let last = index;
    while (last < all.length - 1 && !breakBefore(all[last + 1])) last += 1;
    return all[last];
  };

  const lineOf = (wordElement) => {
    const all = words();
    const index = all.indexOf(wordElement);
    if (index === -1) return null;
    let first = index;
    while (first > 0 && !breakBefore(all[first])) first -= 1;
    let last = index;
    while (last < all.length - 1 && !breakBefore(all[last + 1])) last += 1;
    return { start: first, end: last, from: Number(all[first].dataset.i), to: Number(all[last].dataset.i) };
  };

  const isSpeaker = (element) => {
    const text = (element.textContent || "").trim();
    return /^[A-Z][A-Z .'-]{2,}$/.test(text) && text.split(/\s+/).length <= 3;
  };

  const speechOf = (wordElement) => {
    const all = words();
    const index = all.indexOf(wordElement);
    if (index === -1) return null;
    let first = index;
    while (first > 0 && !isSpeaker(all[first])) first -= 1;
    let last = index;
    while (last < all.length - 1 && !isSpeaker(all[last + 1])) last += 1;
    // no speaker label anywhere in range: a prologue or a scene heading. The sentence is the honest unit there.
    if (!isSpeaker(all[first])) return sentenceOf(wordElement);
    return { start: first, end: last, from: Number(all[first].dataset.i), to: Number(all[last].dataset.i) };
  };

  const unitOf = (wordElement) =>
    GENRE === "poetry" ? lineOf(wordElement) : GENRE === "drama" ? speechOf(wordElement) : sentenceOf(wordElement);

  // the words a reader actually highlighted, not the sentence they sit in
  const selectionOfDOM = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    const inside = (node) => node && (node === text || text.contains(node));
    if (!inside(range.startContainer) || !inside(range.endContainer)) return null;
    const all = words();
    const selected = all.filter((word) => {
      try { return range.intersectsNode(word); } catch { return false; }
    });
    if (!selected.length) return null;
    const first = all.indexOf(selected[0]);
    const last = all.indexOf(selected[selected.length - 1]);
    if (first === -1 || last === -1) return null;
    return { start: first, end: last, from: Number(all[first].dataset.i), to: Number(all[last].dataset.i), quote: sel.toString().trim() };
  };

  const quoteOf = (unit) => {
    const all = words();
    if (!unit) return "";
    return all.slice(unit.start, unit.end + 1).map((w) => plain(w)).join(" ").slice(0, 300);
  };

  // ---------- painting ----------
  const clear = () => words().forEach((w) => w.classList.remove("hl", "on"));
  const paint = async (activeId) => {
    clear();
    const all = words();
    for (const note of await allNotes()) {
      for (const word of all) {
        const i = Number(word.dataset.i);
        if (i >= note.from && i <= note.to) word.classList.toggle("on", note.id === activeId), word.classList.add("hl");
      }
    }
  };

  // ---------- the editor, inline under the sentence's paragraph ----------
  let editor = null;
  let editing = null;
  let outsideHandler = null;

  // a draft is text that differs from the note we opened. It must never be replaced silently.
  const hasDraft = () => {
    const area = editor && editor.querySelector("textarea");
    if (!area) return false;
    return area.value.trim() !== String(editing?.body || "").trim();
  };

  const closeEditor = () => {
      if (outsideHandler) {
        document.removeEventListener("pointerdown", outsideHandler, true);
        outsideHandler = null;
      }
      const sheet = document.querySelector(".note-sheet");
      if (sheet) {
        sheet.classList.remove("up");
        const doomed = sheet;
        setTimeout(() => doomed.remove(), 200);
      }
      if (editor) editor.remove();
      editor = null;
    editing = null;
    paint();
  };

    // a guest may read every line and may not mark one
    const signInPrompt = () => {
      if (document.querySelector(".note-sheet.up")) return;
      const existing = document.querySelector(".note-sheet");
      if (existing) existing.remove();
      const sheet = document.createElement("div");
      sheet.className = "note-sheet up";
      const text = document.createElement("p");
      text.className = "game-q";
      text.textContent = "Sign in to write what you notice.";
      const note = document.createElement("p");
      note.className = "game-alt";
      note.textContent = "Reading is open to anyone. The margin belongs to your class.";
      const link = document.createElement("a");
      link.className = "act";
      link.href = "/login?as=pupil&next=" + encodeURIComponent(location.pathname);
      link.textContent = "Sign in or join a class";
      link.style.display = "inline-block";
      link.style.marginTop = "12px";
      link.style.textDecoration = "none";
      const close = document.createElement("button");
      close.type = "button";
      close.className = "ghost";
      close.textContent = "keep reading";
      close.style.marginLeft = "14px";
      close.addEventListener("click", () => sheet.remove());
      sheet.append(text, note, link, close);
      document.body.appendChild(sheet);
    };

  const openEditor = (selection, existing) => {
    // clicking or selecting while writing must not throw the draft away
    if (hasDraft()) return;
    closeEditor();
    editing = existing ?? null;
    editor = document.createElement("span");
    editor.className = "notebox";

    const quote = document.createElement("span");
    quote.className = "q";
    quote.textContent = existing ? `“${existing.quote}”` : `“${selection.quote || quoteOf(selection)}”`;

    const area = document.createElement("textarea");
    let pastedChars = 0;
    area.addEventListener("paste", (event) => {
      const clip = (event.clipboardData && event.clipboardData.getData("text")) || "";
      pastedChars += clip.length;
    });
    area.placeholder = GENRES[GENRE].question;
    area.maxLength = 240;
    area.value = existing?.body ?? "";

    const tags = document.createElement("span");
    tags.className = "tags";
    let chosen = existing?.tag ?? TAGS[0];
    for (const tag of TAGS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `tag${tag === chosen ? " on" : ""}`;
      button.textContent = tag;
      button.title = TAG_GLOSS[tag] || "";
      button.addEventListener("click", () => {
        chosen = tag;
        tags.querySelectorAll(".tag").forEach((el) => el.classList.toggle("on", el === button));
      });
      tags.append(button);
    }

    const row = document.createElement("span");
    row.className = "row";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "act";
    save.textContent = existing ? "Save note" : "Save note";
    save.addEventListener("click", async () => {
      if (save.dataset.busy === "yes") return;
      save.dataset.busy = "yes";
      save.disabled = true;
      const label = save.textContent;
      save.textContent = "Saving…";
      const progressTimer = setTimeout(() => {
        if (save.textContent === "Saving…") save.textContent = "Still saving…";
      }, 4000);
      const mine = editor;
      const body = area.value.trim();
      if (!body) { clearTimeout(progressTimer); save.dataset.busy = "no"; save.disabled = false; save.textContent = label; return; }
      const anchor = existing ?? selection;
      const result = await putNote({
        id: existing?.id ?? `${unit}:${anchor.from}-${anchor.to}:${Date.now()}`,
        unit,
        slug,
        from: anchor.from,
        to: anchor.to,
        quote: existing?.quote ?? quoteOf(selection),
        body,
        tag: chosen,
        shared: true,
        created: existing?.created ?? new Date().toISOString(),
        pasted: existing ? (existing.pasted || 0) : pastedChars,
      });
      if (editor !== mine) { clearTimeout(progressTimer); return; }
      if (!result || !result.ok) {
        clearTimeout(progressTimer);
        save.dataset.busy = "no";
        save.disabled = false;
        save.textContent = "Not saved — try again";
        return;
      }
      clearTimeout(progressTimer);
      closeEditor();
      await paint();
      await render();
      save.dataset.busy = "no";
      save.disabled = false;
      save.textContent = label;
    });

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "ghost";
    cancel.textContent = "cancel";
    cancel.addEventListener("click", closeEditor);

    row.append(save, cancel);

    if (existing) {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "ghost";
      del.textContent = "delete";
      del.addEventListener("click", async () => {
        const mine = editor;
        const result = await dropNote(existing.id);
        if (editor !== mine) return;
        if (!result || !result.ok) {
          row.querySelector(".del-error")?.remove();
          const error = document.createElement("span");
          error.className = "small del-error";
          error.style.color = "#8d2f2a";
          error.textContent = " Not deleted — try again.";
          row.append(error);
          return;
        }
        closeEditor();
        await paint();
        await render();
      });
      row.append(del);
    }

      editor.append(quote, area, tags, row);

      // IN LINE: directly under the words that were tapped. If the selection ends at a line break, it sits after that
      // break, so the note belongs to the line it was made on and does not push the line's own words apart.
      const all = words();
      const last = all[Math.min(selection.end, all.length - 1)];
      const anchor = last ?? text;
        // the editor is a sheet at the foot of the window: the poem keeps its line breaks
        const sheet = document.createElement("div");
        sheet.className = "note-sheet";
        sheet.appendChild(editor);
        document.body.appendChild(sheet);
        requestAnimationFrame(() => sheet.classList.add("up"));
        outsideHandler = (event) => {
          if (!editor || !editor.isConnected) return;
          if (editor.contains(event.target) || (event.target.closest && event.target.closest(".note-sheet"))) return;
          if (hasDraft()) return;
          closeEditor();
        };
        document.addEventListener("pointerdown", outsideHandler, true);
    area.focus();
    paint(existing?.id);
  };

  // ---------- tap a sentence ----------
    let suppressClick = false;
    let clickSeq = 0;
    text.addEventListener("pointerup", async () => {
      const found = selectionOfDOM();
      if (!found) return;
      // cancel any click handler that is still waiting, then own the next click
      clickSeq += 1;
      suppressClick = true;
      try {
          await ready;
          if (!API.server) { signInPrompt(); return; }
        openEditor(found, null);
      } catch (error) {
        console.error("jollimo: could not anchor the selection", error);
      }
    });

    text.addEventListener("click", async (event) => {
      const seq = ++clickSeq;
      try {
          await ready;
          if (seq !== clickSeq) return;
          if (!API.server) { signInPrompt(); return; }
          if (suppressClick) { suppressClick = false; return; }
        const word = event.target.closest(".w");
        if (!word) return;
        const existingHit = noteCache.find((note) => {
          const i = Number(word.dataset.i);
          return i >= note.from && i <= note.to;
        });
        if (existingHit) {
          const all = words();
          const from = all.findIndex((w) => Number(w.dataset.i) === existingHit.from);
          const to = all.findIndex((w) => Number(w.dataset.i) === existingHit.to);
          openEditor({ start: from === -1 ? 0 : from, end: to === -1 ? 0 : to, from: existingHit.from, to: existingHit.to }, existingHit);
          return;
        }
        const unit = unitOf(word);
        if (!unit) return;
        openEditor(unit, null);
      } catch (error) {
        // a silent failure here is what made a tap do nothing on three books; never again
        console.error("jollimo: could not open the note editor", error);
      }
    });

  // ---------- the margin list ----------
  const list = document.querySelector("[data-list]");
  const empty = document.querySelector("[data-empty]");
    const render = async () => {
      const notes = (await allNotes()).sort((a, b) => a.from - b.from);
      window.__jollimoNotesSeen = notes.length;
      noteCache = notes;

      // clear anything placed before, then put every note back where it belongs: in the text
        text.querySelectorAll(".note-mark").forEach((el) => el.remove());
        document.querySelectorAll(".margin-note").forEach((el) => el.remove());
        let margin = document.querySelector(".note-margin");
        if (!margin) {
          margin = document.createElement("div");
          margin.className = "note-margin";
          document.body.appendChild(margin);
        }
        margin.innerHTML = "";
      const all = words();

      const commentBlock = (comments) => {
        if (!Array.isArray(comments) || !comments.length) return null;
        const wrap = document.createElement("span");
        wrap.className = "note-comments";
        wrap.addEventListener("click", (event) => event.stopPropagation());
        for (const comment of comments) {
          const line = document.createElement("span");
          line.className = "note-comment";
          const who = document.createElement("b");
          who.textContent = comment.by || "your steward";
          const text = document.createElement("span");
          text.textContent = comment.body || "";
          line.append(who, document.createTextNode(" "), text);
          wrap.append(line);
        }
        return wrap;
      };

      for (const note of notes) {
        const lastAt = all.findIndex((word) => Number(word.dataset.i) === note.to);
        const anchor = all[lastAt === -1 ? all.length - 1 : lastAt];
        if (!anchor) continue;

        const box = document.createElement("span");
        box.className = "note-inline";
        box.dataset.noteId = note.id;

        const quote = document.createElement("span");
        quote.className = "q";
        quote.textContent = note.quote ? `“${note.quote}”` : "";

        const body = document.createElement("span");
        body.className = "body";
        body.textContent = note.body;

        const tag = document.createElement("span");
        tag.className = "tagline";
        tag.textContent = note.tag ?? "observation";

        box.append(quote, body, tag);
        const inlineComments = commentBlock(note.comments);
        if (inlineComments) box.append(inlineComments);
        box.title = "Tap to edit this note";
        box.addEventListener("click", (event) => {
          event.stopPropagation();
          const from = all.findIndex((word) => Number(word.dataset.i) === note.from);
          const to = all.findIndex((word) => Number(word.dataset.i) === note.to);
          openEditor({ start: from === -1 ? 0 : from, end: to === -1 ? 0 : to, from: note.from, to: note.to }, note);
        });

          const mark = document.createElement("sup");
          mark.className = "note-mark";
          mark.textContent = String(notes.indexOf(note) + 1);
          mark.title = "Your note on this line";
          mark.addEventListener("click", (event) => {
            event.stopPropagation();
            beginEdit(note);
          });
          anchor.after(mark);

          const aside = document.createElement("aside");
          aside.className = "margin-note";
          aside.dataset.noteId = note.id;
          aside.dataset.anchor = String(note.to);
          aside.append(quote.cloneNode(true), body.cloneNode(true), tag.cloneNode(true));
          const asideComments = commentBlock(note.comments);
          if (asideComments) aside.append(asideComments);
          aside.title = "Tap to edit this note";
          aside.addEventListener("click", () => beginEdit(note));
          margin.append(aside);
          window.__jollimoPlaced = (window.__jollimoPlaced || 0) + 1;

          const wanted = () => {
            const rect = anchor.getBoundingClientRect();
            aside.dataset.want = String(Math.max(0, rect.top + window.scrollY));
          };
          requestAnimationFrame(() => requestAnimationFrame(() => { wanted(); layoutMargin(); }));
      }
      window.__jollimoRendered = window.__jollimoPlaced || 0;

      // stack the margin: each note below the last, never on top of it
      const layoutMargin = () => {
        const container = document.querySelector(".note-margin");
        if (!container) return;
        const notes = [...container.querySelectorAll(".margin-note")]
          .map((el) => ({ el, want: Number(el.dataset.want || 0) }))
          .sort((a, b) => a.want - b.want);
        let cursor = 0;
        for (const item of notes) {
          const top = Math.max(item.want, cursor);
          item.el.style.top = top + "px";
          cursor = top + item.el.offsetHeight + 10;
        }
        if (notes.length) container.style.height = cursor + "px";
      };
      if (!window.__jollimoMarginResize) {
        window.__jollimoMarginResize = true;
        let timer = 0;
        window.addEventListener("resize", () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            document.querySelectorAll(".margin-note").forEach((el) => {
              const word = el.dataset.anchor ? document.querySelector(`.w[data-i="${el.dataset.anchor}"]`) : null;
              if (word) {
                const rect = word.getBoundingClientRect();
                el.dataset.want = String(Math.max(0, rect.top + window.scrollY));
              }
            });
            layoutMargin();
          }, 120);
        }, { passive: true });
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layoutMargin());
      }

      if (list) list.innerHTML = "";
      if (empty) empty.hidden = notes.length > 0;
      await paint();
    };


    const beginEdit = (note) => {
      const all = words();
      const from = all.findIndex((word) => Number(word.dataset.i) === note.from);
      const to = all.findIndex((word) => Number(word.dataset.i) === note.to);
      openEditor({ start: from === -1 ? 0 : from, end: to === -1 ? 0 : to, from: note.from, to: note.to }, note);
    };

  // ---------- export as a printable sheet (Save as PDF) ----------
  const printSheet = async () => {
    const notes = (await allNotes()).sort((a, b) => a.from - b.from);
    const bookTitle = document.title.split("—")[0].trim();
    const sheet = document.createElement("section");
    sheet.className = "print-sheet";
    const rows = notes
      .map(
        (note) =>
          '<article class="print-note">' +
          (note.quote ? '<p class="print-q">“' + note.quote + '”</p>' : "") +
          "<p>" + note.body + "</p>" +
          '<p class="print-meta">' + (note.tag || "observation") + (note.created ? " · " + new Date(note.created).toLocaleDateString("en-GB") : "") + "</p>" +
          "</article>",
      )
      .join("");
    sheet.innerHTML =
      '<h1>' + bookTitle + "</h1>" +
      '<p class="print-meta">' + (notes.length ? notes.length + (notes.length === 1 ? " note" : " notes") : "no notes") + " · " + new Date().toLocaleDateString("en-GB") + "</p>" +
      (rows || "<p>No notes yet.</p>");
    document.body.appendChild(sheet);
    document.body.classList.add("printing");
    window.print();
    setTimeout(() => {
      document.body.classList.remove("printing");
      sheet.remove();
    }, 800);
  };

  document.querySelector("[data-export]")?.addEventListener("click", (event) => {
    event.preventDefault();
    printSheet().catch(() => {});
  });

  // ---------- export / import ----------
  document.querySelector("[data-export-json]")?.addEventListener("click", async () => {
    const payload = { unit, exported: new Date().toISOString(), notes: await allNotes() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${slug}-notes.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  });

  const importInput = document.querySelector("[data-import]");
  document.querySelector("[data-import-button]")?.addEventListener("click", () => importInput?.click());
  importInput?.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      for (const note of payload.notes || []) await putNote({ ...note, unit });
    } catch {
      // a bad file changes nothing
    }
    importInput.value = "";
    await render();
  });

  ready.then(() => render()).catch((error) => console.error("jollimo: render failed", error));
})();
