(() => {
  if (!(document.body.classList.contains("preview") || document.body.classList.contains("app-live"))) return;
  const reading = document.querySelector(".reading-body");
  const panel = document.querySelector('[data-panel="commentary"]');
  if (!reading || !panel) return;
  const book = reading.dataset.book;
  const chapter = reading.dataset.chapter;
  const unit = reading.dataset.unit;
  const fieldUrl = "/field?book=" + encodeURIComponent(book) + "&chapter=" + encodeURIComponent(chapter) + "&unit=" + encodeURIComponent(unit);
  const notesUrl = "/notes?book=" + encodeURIComponent(book) + "&chapter=" + encodeURIComponent(chapter) + "&unit=" + encodeURIComponent(unit);

  const getJson = (url) =>
    fetch(url, { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null);

  const style = document.createElement("style");
  style.textContent = `
    .note-source-switch{display:flex;gap:4px;margin:0 0 12px;padding:3px;border:1px solid var(--rule);border-radius:999px;width:max-content;max-width:100%}
    .note-source-switch button{appearance:none;border:0;border-radius:999px;background:transparent;color:var(--muted);cursor:pointer;font:650 9px/1.2 var(--sans,ui-sans-serif);letter-spacing:.12em;text-transform:uppercase;padding:7px 11px;white-space:nowrap}
    .note-source-switch button:hover{color:var(--ink)}
    .note-source-switch button[aria-selected="true"]{background:var(--ink);color:var(--paper)}
    .note-source-switch button span{opacity:.65;margin-left:4px}
    .note-source-empty{margin:10px 0 18px;color:var(--muted);font:15px/1.5 var(--serif,Georgia,serif)}
    .note-source-list[hidden]{display:none}
    .note-card[data-source="mine"]{border-left-color:var(--plum)}
    .note-card .note-comments{margin:8px 0 0;padding:7px 0 0;border-top:1px solid var(--rule)}
    .note-card .note-comment{margin:0 0 5px;color:var(--muted);font:12px/1.45 var(--serif,Georgia,serif)}
    .note-card .note-comment:last-child{margin-bottom:0}
    .note-card .note-comment strong{color:var(--ink);font-family:var(--sans,ui-sans-serif);font-size:10px;font-weight:650}
  `;
  panel.prepend(style);

  const cardFor = (note, { mine = false } = {}) => {
    const card = document.createElement("article");
    card.className = "note-card live note-open" + (mine ? " mine" : "");
    card.classList.toggle("teacher", note.role === "teacher");
    card.dataset.thread = note.id;
    card.dataset.quote = note.quote || "";
    card.dataset.body = note.body || "";
    card.dataset.author = mine ? "you" : (note.penName || "a reader");
    card.dataset.role = note.role || "pupil";
    card.dataset.tag = note.tag || "note";
    card.dataset.source = mine ? "mine" : "club";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", "Open thread: " + (note.body || ""));

    const quote = document.createElement("p");
    quote.className = "note-quote";
    if (note.quote) quote.textContent = "“" + note.quote + "”";
    const body = document.createElement("p");
    body.className = "note-body";
    body.innerHTML = (window.__jollimoMentionHtml || ((value) => value))(note.body || "");
    const meta = document.createElement("p");
    meta.className = "note-meta";
    meta.textContent = mine
      ? "you · " + (note.tag || "annotation") + (note.shared ? " · shared" : " · private")
      : (note.penName || "a reader") + " · " + (note.tag || "note") + (note.pin ? " · teacher prompt" : "");
    attachWeekBadge(meta, note);
    if (note.quote) card.append(quote);
    card.append(body, meta);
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

  Promise.all([
    getJson(fieldUrl),
    getJson(notesUrl),
    fetch("/me", { credentials: "same-origin" }).then((response) => response.ok).catch(() => false),
  ]).then(([field, mine, signedIn]) => {
    const clubNotes = (field?.groups || [])
      .flatMap((group) => [...(group.visible || []), ...(group.hidden || [])])
      .filter((note) => note.tag !== "esl");
    const myNotes = (mine?.notes || []).filter((note) => note.tag !== "esl");

    panel.querySelectorAll(".note-card, .more-notes, .live-field-list, .empty, .teacher-prompt, .live-field-status").forEach((node) => node.remove());

    const switchBar = document.createElement("div");
    switchBar.className = "note-source-switch";
    switchBar.setAttribute("role", "tablist");
    switchBar.setAttribute("aria-label", "Annotation source");
    switchBar.innerHTML = `
      <button type="button" role="tab" data-note-source="club" aria-selected="true">Club <span>${clubNotes.length}</span></button>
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
    clubEmpty.textContent = signedIn ? "No club annotations on this unit yet." : "Sign in to see the club field.";
    clubEmpty.hidden = clubNotes.length > 0;

    const mineEmpty = document.createElement("p");
    mineEmpty.className = "note-source-empty";
    mineEmpty.dataset.noteSource = "mine";
    mineEmpty.textContent = signedIn ? "You have not annotated this unit yet." : "Sign in to see your annotations.";
    mineEmpty.hidden = myNotes.length > 0 || !signedIn ? myNotes.length > 0 : false;

    // Keep one empty state visible per source, and swap both together.
    const emptyFor = (source) => (source === "mine" ? mineEmpty : clubEmpty);
    const listFor = (source) => (source === "mine" ? mineList : clubList);
    const setSource = (source) => {
      const active = source === "mine" ? "mine" : "club";
      for (const button of switchBar.querySelectorAll("[data-note-source]")) {
        button.setAttribute("aria-selected", button.dataset.noteSource === active ? "true" : "false");
      }
      for (const list of [clubList, mineList]) list.hidden = list.dataset.noteSource !== active;
      for (const empty of [clubEmpty, mineEmpty]) empty.hidden = empty.dataset.noteSource !== active || !empty.textContent;
      const activeEmpty = emptyFor(active);
      const activeList = listFor(active);
      activeEmpty.hidden = active === "mine" ? myNotes.length > 0 : clubNotes.length > 0;
      activeList.hidden = active === "mine" ? myNotes.length === 0 : clubNotes.length === 0;
      try { localStorage.setItem("jollimo.noteSource", active); } catch {}
      const count = active === "mine" ? myNotes.length : clubNotes.length;
      const heading = document.querySelector("#margin-notes > h2");
      if (heading) heading.textContent = (active === "mine" ? "My annotations" : "Class field") + " · " + count + " " + (count === 1 ? "note" : "notes");
      const tabCount = document.querySelector('[data-mode="commentary"] span');
      if (tabCount) tabCount.textContent = String(count);
    };
    for (const button of switchBar.querySelectorAll("[data-note-source]")) {
      button.addEventListener("click", () => setSource(button.dataset.noteSource));
    }

    panel.prepend(switchBar, mineEmpty, mineList, clubEmpty, clubList);
    let initial = "club";
    try { initial = localStorage.getItem("jollimo.noteSource") === "mine" ? "mine" : "club"; } catch {}
    setSource(initial);

    for (const note of [...clubNotes, ...myNotes]) {
      const from = Number(note.from) || 0;
      const to = Number(note.to) || from;
      for (let i = from; i <= to; i += 1) document.querySelector(`.reading-body .word[data-i="${i}"]`)?.classList.add("noted");
    }
  });
})();
