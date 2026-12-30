(() => {
  if (!(document.body.classList.contains("preview") || document.body.classList.contains("app-live"))) return;
  const reading = document.querySelector(".reading-body");
  const panel = document.querySelector('[data-panel="commentary"]');
  if (!reading || !panel) return;
  const book = reading.dataset.book;
  const chapter = reading.dataset.chapter;
  const unit = reading.dataset.unit;
  const fieldUrl = "/field?book=" + encodeURIComponent(book) + "&chapter=" + encodeURIComponent(chapter) + "&unit=" + encodeURIComponent(unit);

  const getJson = (url) =>
    fetch(url, { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null);
  // If the mention renderer is unavailable, render the note body as text,
  // never as raw HTML. An absent script must not turn into an XSS sink.
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));

  const style = document.createElement("style");
  style.textContent = `
    .note-source-switch{display:flex;gap:4px;margin:0 0 12px;padding:3px;border:1px solid var(--rule);border-radius:999px;width:max-content;max-width:100%}
    .note-source-switch button{appearance:none;border:0;border-radius:999px;background:transparent;color:var(--muted);cursor:pointer;font:650 11px/1.2 var(--sans,ui-sans-serif);letter-spacing:.12em;text-transform:uppercase;padding:7px 11px;white-space:nowrap}
    .note-source-switch button:hover{color:var(--ink)}
    .note-source-switch button[aria-selected="true"]{background:var(--ink);color:var(--paper)}
    .note-source-switch button span{opacity:.65;margin-left:4px}
    .note-filter-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 12px}
    .note-filter-bar button{appearance:none;border:1px solid var(--rule);border-radius:999px;background:transparent;color:var(--muted);cursor:pointer;font:600 11px/1.2 var(--sans,ui-sans-serif);padding:6px 9px}
    .note-filter-bar button:hover{color:var(--ink)}
    .note-filter-bar button[aria-pressed="true"]{border-color:var(--ink);color:var(--ink)}
    .note-filter-bar button span{opacity:.65;margin-left:3px}
    .note-filter-bar .note-mark-read{margin-left:auto;border-color:transparent;text-decoration:underline;text-underline-offset:2px}
    .note-source-empty{margin:10px 0 18px;color:var(--muted);font:15px/1.5 var(--serif,Georgia,serif)}
    .note-source-list[hidden]{display:none}
    .note-card[hidden]{display:none}
    .note-card[data-source="mine"]{border-left-color:var(--plum)}
    .note-card .note-comments{margin:8px 0 0;padding:7px 0 0;border-top:1px solid var(--rule)}
    .note-card .note-comment{margin:0 0 5px;color:var(--muted);font:12px/1.45 var(--serif,Georgia,serif)}
    .note-card .note-comment:last-child{margin-bottom:0}
    .note-card .note-comment strong{color:var(--ink);font-family:var(--sans,ui-sans-serif);font-size:11px;font-weight:650}
    .note-card .note-author-link{color:inherit;text-decoration:none;border-bottom:1px solid var(--rule)}
    .note-card .note-author-link:hover{color:var(--plum);border-color:var(--plum)}
    .note-card .paste-cue{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:baseline;margin:8px 0 0;padding:5px 8px;border:1px solid var(--rule,rgba(35,32,25,.16));border-radius:6px;background:var(--paper-deep,#ead7be);color:var(--muted,#6b6256);font-family:var(--sans,ui-sans-serif,system-ui,sans-serif);font-size:11px;line-height:1.45;letter-spacing:.01em}
    .note-card .paste-cue strong{color:var(--ink,#232019);font-size:11px;font-weight:650;letter-spacing:.1em;text-transform:uppercase}
  `;
  panel.prepend(style);

  const annotationTaxonomy = (() => {
    try {
      const node = document.getElementById("annotation-taxonomy");
      return node ? JSON.parse(node.textContent || "{}") : {};
    } catch {
      return {};
    }
  })();
  const annotationLabel = (note) => {
    const tag = note.tag || "note";
    const family = annotationTaxonomy[tag];
    if (!family) return tag;
    const subtype = note.subtype ? family.subtypes?.find((item) => item.id === note.subtype)?.label || note.subtype : "";
    return family.label + (subtype ? " · " + subtype : "");
  };

  const cardFor = (note, { mine = false } = {}) => {
    const card = document.createElement("article");
    card.className = "note-card live note-open" + (mine ? " mine" : "");
    card.classList.toggle("teacher", note.role === "teacher");
    card.dataset.noteId = String(note.id || "");
    card.dataset.thread = note.id;
    card.dataset.quote = note.quote || "";
    card.dataset.body = note.body || "";
    card.dataset.author = mine ? "you" : (note.penName || "a reader");
    card.dataset.role = note.role || "pupil";
    card.dataset.tag = note.tag || "note";
    card.dataset.subtype = note.subtype || "";
    card.dataset.source = mine ? "mine" : "club";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", "Open thread: " + (note.body || ""));

    const quote = document.createElement("p");
    quote.className = "note-quote";
    if (note.quote) quote.textContent = "“" + note.quote + "”";
    const body = document.createElement("p");
    body.className = "note-body";
    body.innerHTML = (window.__jollimoMentionHtml || escapeHtml)(note.body || "");
    const meta = document.createElement("p");
    meta.className = "note-meta";
    if (mine) {
      const state = note.held
        ? (note.heldReason === "gloss" ? " · glossary (use ESL support)" : " · held for review")
        : note.shared ? " · shared" : " · review pending";
      meta.textContent = "you · " + annotationLabel(note) + state;
    } else if (note.accountId && note.role !== "teacher") {
      const author = document.createElement("a");
      author.className = "note-author-link";
      author.href = `/reader?id=${encodeURIComponent(note.accountId)}`;
      author.textContent = note.penName || "a reader";
      author.addEventListener("click", (event) => event.stopPropagation());
      meta.append(author, document.createTextNode(" · " + annotationLabel(note) + (note.pin ? " · teacher prompt" : "")));
    } else {
      meta.textContent = (note.penName || "a reader") + " · " + annotationLabel(note) + (note.pin ? " · teacher prompt" : "");
    }
    attachWeekBadge(meta, note);
    if (note.quote) card.append(quote);
    card.append(body, meta);
    if (note.pasteCue) {
      const cue = document.createElement("p");
      cue.className = "paste-cue";
      cue.title = note.pasteCue.detail || "";
      const label = document.createElement("strong");
      label.textContent = note.pasteCue.label || "Paste signal";
      cue.append(label, document.createTextNode(" " + (note.pasteCue.text || "")));
      card.append(cue);
    }
    if (mine && note.comments?.length) {
      const comments = document.createElement("div");
      comments.className = "note-comments";
      for (const comment of note.comments) {
        const line = document.createElement("p");
        line.className = "note-comment";
        const who = document.createElement("strong");
        who.textContent = comment.by || "your steward";
        line.append(who, document.createTextNode(" · " + (comment.body || "")));
        comments.append(line);
      }
      card.append(comments);
    }
    return card;
  };

  const fieldPromise = window.__jollimoReaderData
    ? window.__jollimoReaderData.then((data) => data || getJson(fieldUrl))
    : getJson(fieldUrl);
  Promise.all([
    fieldPromise,
    (window.__jollimoMe
      ? window.__jollimoMe().then(Boolean)
      : fetch("/me", { credentials: "same-origin" }).then((response) => response.ok).catch(() => false)),
  ]).then(([field, signedIn]) => {
    const clubNotes = (field?.groups || [])
      .flatMap((group) => [...(group.visible || []), ...(group.hidden || [])])
      .filter((note) => note.tag !== "esl");
    const myNotes = (field?.mine || []).filter((note) => note.tag !== "esl");

    panel.querySelectorAll(".note-card, .more-notes, .live-field-list, .empty, .teacher-prompt, .live-field-status").forEach((node) => node.remove());

    const switchBar = document.createElement("div");
    switchBar.className = "note-source-switch";
    switchBar.setAttribute("role", "tablist");
    switchBar.setAttribute("aria-label", "Annotation source");
    switchBar.innerHTML = `
      <button type="button" role="tab" data-note-source="club" aria-selected="true">Shared <span>${clubNotes.length}</span></button>
      <button type="button" role="tab" data-note-source="mine" aria-selected="false">Mine <span>${myNotes.length}</span></button>
    `;

    const clubList = document.createElement("div");
    clubList.className = "live-field-list note-source-list";
    clubList.dataset.noteSource = "club";
    for (const note of clubNotes) clubList.append(cardFor(note));

    const mineList = document.createElement("div");
    mineList.className = "live-field-list note-source-list";
    mineList.dataset.noteSource = "mine";
    mineList.hidden = true;
    for (const note of myNotes) mineList.append(cardFor(note, { mine: true }));

    const clubEmpty = document.createElement("p");
    clubEmpty.className = "note-source-empty";
    clubEmpty.dataset.noteSource = "club";
    clubEmpty.textContent = signedIn ? "No shared annotations on this unit yet." : "Sign in to see the shared field.";

    const mineEmpty = document.createElement("p");
    mineEmpty.className = "note-source-empty";
    mineEmpty.dataset.noteSource = "mine";
    mineEmpty.textContent = signedIn ? "You have not annotated this unit yet." : "Sign in to see your annotations.";

    const filterBar = document.createElement("div");
    filterBar.className = "note-filter-bar";
    filterBar.setAttribute("role", "group");
    filterBar.setAttribute("aria-label", "Filter annotations");
    filterBar.innerHTML = `
      <button type="button" data-note-filter="all" aria-pressed="true">All</button>
      <button type="button" data-note-filter="teacher" aria-pressed="false">Teacher <span>0</span></button>
      <button type="button" data-note-filter="unread" aria-pressed="false">Unread <span>0</span></button>
      <button type="button" class="note-mark-read">Mark read</button>
    `;

    const seenKey = `jollimo.annotationSeen.${book}.${chapter}.${unit}`;
    const seen = new Set();
    try {
      const stored = JSON.parse(localStorage.getItem(seenKey) || "[]");
      if (Array.isArray(stored)) for (const id of stored) seen.add(String(id));
    } catch {}
    const saveSeen = () => {
      try { localStorage.setItem(seenKey, JSON.stringify([...seen])); } catch {}
    };

    let activeSource = "club";
    let activeFilter = "all";
    const emptyFor = (source) => (source === "mine" ? mineEmpty : clubEmpty);
    const listFor = (source) => (source === "mine" ? mineList : clubList);
    const notesFor = (source) => (source === "mine" ? myNotes : clubNotes);
    const matches = (note, source) => {
      if (activeFilter === "all") return true;
      if (activeFilter === "teacher") return source === "mine" ? Boolean(note.comments?.length) : note.role === "teacher";
      return !seen.has(String(note.id));
    };
    const setSource = (source) => {
      activeSource = source === "mine" ? "mine" : "club";
      if (activeSource === "mine" && activeFilter === "teacher") activeFilter = "all";
      update();
    };
    const setFilter = (filter) => {
      activeFilter = ["teacher", "unread"].includes(filter) ? filter : "all";
      update();
    };
    const update = () => {
      const active = activeSource;
      const notes = notesFor(active);
      const list = listFor(active);
      const empty = emptyFor(active);
      for (const button of switchBar.querySelectorAll("[data-note-source]")) {
        button.setAttribute("aria-selected", button.dataset.noteSource === active ? "true" : "false");
      }
      for (const list of [clubList, mineList]) list.hidden = list.dataset.noteSource !== active;
      for (const item of [clubEmpty, mineEmpty]) item.hidden = item.dataset.noteSource !== active;
      const filtered = notes.filter((note) => matches(note, active));
      for (const card of list.querySelectorAll(".note-card")) {
        const note = notes.find((item) => String(item.id) === card.dataset.noteId);
        card.hidden = !note || !matches(note, active);
      }
      const teacherCount = notes.filter((note) => active === "mine" ? Boolean(note.comments?.length) : note.role === "teacher").length;
      const unreadCount = notes.filter((note) => !seen.has(String(note.id))).length;
      for (const button of filterBar.querySelectorAll("[data-note-filter]")) {
        button.setAttribute("aria-pressed", button.dataset.noteFilter === activeFilter ? "true" : "false");
        if (button.dataset.noteFilter === "teacher") button.hidden = active === "mine";
        if (button.dataset.noteFilter === "teacher") button.querySelector("span").textContent = String(teacherCount);
        if (button.dataset.noteFilter === "unread") button.querySelector("span").textContent = String(unreadCount);
      }
      empty.hidden = filtered.length > 0;
      if (!signedIn) {
        empty.textContent = active === "mine" ? "Sign in to see your annotations." : "Sign in to see the shared field.";
      } else if (activeFilter === "unread") {
        empty.textContent = "No unread annotations in this view.";
      } else if (activeFilter === "teacher") {
        empty.textContent = active === "mine" ? "No teacher replies on your annotations yet." : "No teacher annotations on this unit yet.";
      } else {
        empty.textContent = active === "mine" ? "You have not annotated this unit yet." : "No shared annotations on this unit yet.";
      }
      try { localStorage.setItem("jollimo.noteSource", active); } catch {}
      const count = filtered.length;
      const heading = document.querySelector("#margin-notes > h2");
      if (heading) heading.textContent = (active === "mine" ? "My annotations" : "Shared") + " · " + count + " " + (count === 1 ? "annotation" : "annotations");
      const tabCount = document.querySelector('[data-mode="commentary"] span');
      if (tabCount) tabCount.textContent = String(count);
    };
    for (const button of switchBar.querySelectorAll("[data-note-source]")) {
      button.addEventListener("click", () => setSource(button.dataset.noteSource));
    }
    for (const button of filterBar.querySelectorAll("[data-note-filter]")) {
      button.addEventListener("click", () => setFilter(button.dataset.noteFilter));
    }
    filterBar.querySelector(".note-mark-read").addEventListener("click", () => {
      for (const note of notesFor(activeSource)) seen.add(String(note.id));
      saveSeen();
      update();
    });
    const markCardSeen = (event) => {
      const card = event.target.closest(".note-card");
      if (!card?.dataset.noteId) return;
      seen.add(card.dataset.noteId);
      saveSeen();
      update();
    };
    for (const list of [clubList, mineList]) list.addEventListener("click", markCardSeen);

    panel.prepend(switchBar, filterBar, mineEmpty, mineList, clubEmpty, clubList);
    let initial = "club";
    try { initial = localStorage.getItem("jollimo.noteSource") === "mine" ? "mine" : "club"; } catch {}
    activeSource = initial;
    update();

    for (const note of [...clubNotes, ...myNotes]) {
      const from = Number(note.from) || 0;
      const to = Number(note.to) || from;
      for (let i = from; i <= to; i += 1) document.querySelector(`.reading-body .word[data-i="${i}"]`)?.classList.add("noted");
    }
  });
})();
