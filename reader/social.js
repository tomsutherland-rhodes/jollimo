// THE FIELD, ON THE PAGE 鈥?THREADS, LIFTS, TRACES.
//
// A shared root note is a thread, not a comment. Replies hang from it; voting is on the thread; a lift makes another reader's
// thread eligible without touching its score; a trace is a typed, evidenced edge to another text. The lead is marked in
// words only. Nothing here counts anything for a mark.
(() => {
  const text = document.querySelector(".text");
  if (!text || !window.fetch) return;
  const book = text.dataset.book || text.dataset.slug;
  if (!book) return;

  const panel = document.createElement("section");
  panel.className = "social";
  panel.id = "class-room";
  panel.innerHTML =
    '<div class="social-tabs">' +
    '<button class="tab on" data-tab="wall">Class notes</button>' +
    '<button class="tab" data-tab="chat">Chat about this book</button>' +
    '<button class="tab" data-tab="room">Class room</button>' +
    "</div>" +
    '<div class="social-body" data-body></div>';
  const host = document.querySelector(".unit") || document.querySelector(".frame") || document.body;
  host.appendChild(panel);

  const body = panel.querySelector("[data-body]");
  const tabs = Array.from(panel.querySelectorAll(".tab"));
  let mode = "wall";
  let timer = null;
  let targets = null;

  const esc = (value) =>
    String(value).replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));

  const mentionHtml = (value) => esc(value).replace(
    /(^|[\s([{])@([A-Z][A-Za-z0-9'’\-]*(?:\s+[A-Z][A-Za-z0-9'’\-]*){0,2})/g,
    (whole, before, name) => before + '<span class="reader-mention">@' + name + "</span>",
  );

  const when = (iso) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  const rel = (value) => ({ echo: "echo", source: "source", answer: "answer", translation: "translation", adaptation: "adaptation" }[value] || value);

  const clearAnchor = () => {
    text.querySelectorAll(".w.anchor-hit").forEach((word) => word.classList.remove("anchor-hit"));
    document.querySelectorAll(".line-note.selected").forEach((note) => note.classList.remove("selected"));
  };

  const highlightAnchor = (from, to, note) => {
    clearAnchor();
    const start = Number(from || 0);
    const end = Math.max(start, Number(to || start));
    text.querySelectorAll(".w").forEach((word) => {
      const index = Number(word.dataset.i);
      if (index >= start && index <= end) word.classList.add("anchor-hit");
    });
    if (note) note.classList.add("selected");
  };

  const thumbIcon = (value) =>
    value === 1
      ? '<svg class="vote-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v10H4V10h3zm3 10V9l4-6c1.6 0 3 1.4 3 3v3h4.2c1.2 0 2 1 1.8 2.1l-1.2 7.8c-.2 1.2-1.2 2.1-2.4 2.1H10z"/></svg>'
      : '<svg class="vote-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14V4H4v10h3zm3-10v11l4 6c1.6 0 3-1.4 3-3v-3h4.2c1.2 0 2-1 1.8-2.1l-1.2-7.8C19.6 3.9 18.6 3 17.4 3H10z"/></svg>';

  const weekBadge = (person) => {
    if (!person || person.role === "teacher") return "";
    const score = Number(person.weeklyScore);
    if (!Number.isFinite(score)) return "";
    return '<span class="reader-week" title="Weekly reading average, Monday to Sunday" aria-label="Weekly reading score ' + score.toFixed(1) + ' out of 10">' + score.toFixed(1) + "</span>";
  };

  const button = (label, value, comment) =>
    '<button class="vote-btn ' + (value === 1 ? "up" : "down") + (comment.myVote === value ? " on" : "") + '" data-vote="' + value + '" data-note="' + esc(comment.id) + '" aria-label="' + label + '" title="' + label + '">' +
    thumbIcon(value) + '<span class="vote-label">' + label + "</span></button>";

  const voteForm = (comment, value) =>
    '<form class="vote-form" data-note="' + esc(comment.id) + '" data-value="' + value + '">' +
    '<label class="vf-label">Add a sentence (optional)</label>' +
    '<textarea name="restatement" rows="2" maxlength="400" placeholder="They are saying that鈥?></textarea>' +
    (value === -1
      ? '<label class="vf-label">Why does it not belong?</label>' +
        '<select name="reason"><option value="off">off the passage</option><option value="misread">misreads the line</option><option value="hostile">attacks a person, not a reading</option></select>'
      : "") +
    '<div class="vf-row"><button class="act small" type="submit">' + (value === 1 ? "Post helpful vote" : "Post concern") + "</button>" +
    '<button class="ghost small" type="button" data-cancel>cancel</button>' +
    '<span class="vf-error" role="alert"></span></div>' +
    "</form>";

  const replyForm = (comment) =>
    '<form class="reply-form" data-parent="' + esc(comment.id) + '">' +
    '<textarea name="body" rows="2" maxlength="400" placeholder="Reply to this reading鈥?></textarea>' +
    '<div class="vf-row"><button class="act small" type="submit">Reply</button>' +
    '<button class="ghost small" type="button" data-cancel>cancel</button>' +
    '<span class="vf-error" role="alert"></span></div></form>';

  const liftForm = (comment) =>
    '<form class="lift-form" data-note="' + esc(comment.id) + '">' +
    '<label class="vf-label">What would the class miss without this reading?</label>' +
    '<textarea name="reason" rows="2" maxlength="300" placeholder="One sentence naming what the reader saw."></textarea>' +
    '<div class="vf-row"><button class="act small" type="submit">Lift this reading</button>' +
    '<button class="ghost small" type="button" data-cancel>cancel</button>' +
    '<span class="vf-error" role="alert"></span></div></form>';

  const traceForm = (comment) => {
    const options = (targets || []).map((target) => '<option value="' + esc(target.slug) + '">' + (target.current ? "This text 鈥?" : "Another text 鈥?") + esc(target.title) + " 鈥?" + esc(target.author) + "</option>").join("");
    return (
      '<form class="trace-form" data-note="' + esc(comment.id) + '">' +
      '<label class="vf-label">Reference text</label>' +
      '<select name="book">' + (options || "<option value=''>loading鈥?/option>") + "</select>" +
      '<label class="vf-label">Chapter or poem</label>' +
      '<select name="unit"></select>' +
      '<select name="relation"><option value="echo">echo</option><option value="source">source</option><option value="answer">answer</option><option value="translation">translation</option><option value="adaptation">adaptation</option></select>' +
      '<textarea name="evidence" rows="2" maxlength="400" placeholder="Name the evidence 鈥?the phrase, the date, the edition."></textarea>' +
      '<div class="vf-row"><button class="act small" type="submit">Trace this connection</button>' +
      '<button class="ghost small" type="button" data-cancel>cancel</button>' +
      '<span class="vf-error" role="alert"></span></div></form>'
    );
  };

  const submitForm = async (form, url, fields) => {
    const error = form.querySelector(".vf-error");
    const button = form.querySelector('button[type="submit"]');
    const label = button ? button.textContent : "";
    if (button) {
      button.disabled = true;
      button.textContent = "Sending鈥?;
    }
    if (error) error.textContent = "";
    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(fields),
      });
    } catch {
      if (button) { button.disabled = false; button.textContent = label; }
      if (error) error.textContent = "Not sent. Try again.";
      return false;
    }
    const answer = await response.json().catch(() => ({}));
    if (!answer.ok) {
      if (button) { button.disabled = false; button.textContent = label; }
      if (error) error.textContent = answer.error || "That was not counted.";
      return false;
    }
    return true;
  };

  const threadBlock = (comment, field) => {
    const block = document.createElement("div");
    block.className = "line-note thread" + (comment.lead ? " lead" : "") + (comment.lifted ? " lifted" : "") + (comment.role === "teacher" ? " teacher" : "");
    block.dataset.anchor = String(comment.to || comment.from || "");
    block.dataset.from = String(comment.from || 0);
    block.dataset.to = String(comment.to || comment.from || 0);
    const helps = (comment.votes || []).filter((vote) => Number(vote.value) === 1).length;
    const against = (comment.votes || []).filter((vote) => Number(vote.value) === -1).length;
    const traces = (comment.traces || [])
      .map((trace) => '<li>traced to <b>' + esc(trace.targetBook) + (trace.targetUnit ? " 路 " + esc(trace.targetUnit) : "") + "</b> 路 " + esc(rel(trace.relation)) + " 鈥?" + esc(trace.evidence) + "</li>")
      .join("");
    block.innerHTML =
      (comment.lead ? '<p class="lead-badge">Most useful on this line</p>' : "") +
      (comment.lifted ? '<p class="lift-badge">lifted by ' + esc(comment.liftedBy) + (comment.liftReason ? " 路 " + esc(comment.liftReason) : "") + "</p>" : "") +
      (comment.quote ? '<p class="q">鈥? + esc(comment.quote) + '鈥?/p>' : "") +
      '<p class="b">' + mentionHtml(comment.body) + '</p>' +
      '<p class="by"><a class="note-author" href="/reader?id=' + encodeURIComponent(comment.accountId || "") + '">' + esc(comment.penName) + "</a>" + weekBadge(comment) + " 路 " + esc(comment.tag) + " 路 " + esc(when(comment.created)) + "</p>" +
      '<p class="thread-tally">' + ((helps || against) ? helps + " helpful 路 " + against + " not useful" : "No votes yet") + ((comment.replies || []).length ? " 路 " + comment.replies.length + " repl" + (comment.replies.length === 1 ? "y" : "ies") : "") + "</p>" +
      '<p class="thread-heat">' + [1, 2, 3, 4, 5].map((n) => '<i class="' + (n <= Number(comment.heat?.level || 0) ? "on" : "") + '"></i>').join("") + " heat " + Number(comment.heat?.level || 0) + "/5</p>" +
      (field.voting ? '<div class="quick-vote">' + button("Helpful", 1, comment) + button("Not useful", -1, comment) + "</div>" : "") +
      '<div class="thread-room-row"><a class="ghost small" href="/thread?id=' + encodeURIComponent(comment.id) + '&back=' + encodeURIComponent(location.pathname + location.search) + '">Open room</a><button class="thread-toggle ghost small" data-act="thread">Open thread</button></div>' +
      (traces ? '<ul class="trace-list">' + traces + "</ul>" : "") +
      ((comment.replies || []).length
        ? '<details class="replies"><summary>' + comment.replies.length + " repl" + (comment.replies.length === 1 ? "y" : "ies") + "</summary>" +
          comment.replies.map((reply) => '<div class="reply"><p class="b">' + mentionHtml(reply.body) + '</p><p class="by">' + esc(reply.penName) + weekBadge(reply) + " 路 " + esc(when(reply.created)) + "</p></div>").join("") +
          "</details>"
        : "") +
      '<div class="thread-actions">' +
      '<div class="act-row">' +
      '<button class="ghost small" data-act="reply">Reply</button>' +
      '<button class="ghost small" data-act="lift"' + (comment.lifted ? " disabled" : "") + ">" + (comment.lifted ? "Lifted" : "Lift") + "</button>" +
      '<button class="ghost small" data-act="trace">Trace</button>' +
      "</div></div>";

    const open = (html) => {
      const existing = block.querySelector(".inline-form");
      if (existing) existing.remove();
      const holder = document.createElement("div");
      holder.className = "inline-form";
      holder.innerHTML = html;
      block.appendChild(holder);
      requestAnimationFrame(() => layoutFieldMargin());
      return holder.firstElementChild;
    };

    block.querySelectorAll(".vote-btn").forEach((voteButton) => {
      voteButton.addEventListener("click", () => {
        const form = open(voteForm(comment, Number(voteButton.dataset.vote)));
        form.querySelector("textarea").focus();
        form.querySelector("[data-cancel]").addEventListener("click", () => form.remove());
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const restatement = form.querySelector("textarea").value.trim();
          const reason = form.querySelector("select") ? form.querySelector("select").value : "";
          if (await submitForm(form, "/vote", { note: comment.id, value: String(voteButton.dataset.vote), restatement, reason })) { form.closest(".inline-form")?.remove(); await renderField(); }
        });
      });
    });

    block.querySelector('[data-act="thread"]').addEventListener("click", (event) => {
      event.stopPropagation();
      const open = block.classList.toggle("thread-open");
      block.querySelector('[data-act="thread"]').textContent = open ? "Close thread" : "Open thread";
      const replies = block.querySelector("details.replies");
      if (replies) replies.open = open;
      layoutFieldMargin();
    });

    block.addEventListener("click", (event) => {
      if (event.target.closest("button, a, form, textarea, select, details, summary")) return;
      highlightAnchor(comment.from, comment.to, block);
      const open = block.classList.toggle("thread-open");
      block.querySelector('[data-act="thread"]').textContent = open ? "Close thread" : "Open thread";
      const replies = block.querySelector("details.replies");
      if (replies) replies.open = open;
      layoutFieldMargin();
    });

    block.querySelector('[data-act="reply"]').addEventListener("click", () => {
      const form = open(replyForm(comment));
      form.querySelector("textarea").focus();
      form.querySelector("[data-cancel]").addEventListener("click", () => form.remove());
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (await submitForm(form, "/reply", { parent: comment.id, body: form.querySelector("textarea").value })) { form.closest(".inline-form")?.remove(); await renderField(); }
      });
    });

    block.querySelector('[data-act="lift"]').addEventListener("click", async () => {
      if (comment.lifted) return;
      const form = open(liftForm(comment));
      form.querySelector("textarea").focus();
      form.querySelector("[data-cancel]").addEventListener("click", () => form.remove());
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (await submitForm(form, "/lift", { note: comment.id, reason: form.querySelector("textarea").value })) { form.closest(".inline-form")?.remove(); await renderField(); }
      });
    });

    block.querySelector('[data-act="trace"]').addEventListener("click", async () => {
      if (!targets) {
        const response = await fetch("/trace-targets?book=" + encodeURIComponent(book), { credentials: "same-origin" });
        const data = await response.json().catch(() => ({}));
        targets = data.targets || [];
      }
      const form = open(traceForm(comment));
      const bookSelect = form.querySelector('select[name="book"]');
      const unitSelect = form.querySelector('select[name="unit"]');
      const paintUnits = () => {
        const selected = (targets || []).find((target) => target.slug === bookSelect.value);
        unitSelect.innerHTML = (selected?.units || []).map((unit) => '<option value="' + esc(unit.title) + '">' + esc(unit.title) + "</option>").join("");
      };
      bookSelect.addEventListener("change", paintUnits);
      paintUnits();
      form.querySelector("[data-cancel]").addEventListener("click", () => form.remove());
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fields = {
          note: comment.id,
          book: form.querySelector('select[name="book"]').value,
          relation: form.querySelector('select[name="relation"]').value,
          evidence: form.querySelector("textarea").value,
          unit: unitSelect.value,
        };
        if (await submitForm(form, "/trace", fields)) { form.closest(".inline-form")?.remove(); await renderField(); }
      });
    });

    return block;
  };

  // The class's notes live in the right margin, aligned to their paragraph 鈥?never after the text.
  const fieldMargin = () => {
    let margin = document.querySelector(".field-margin");
    if (!margin) {
      margin = document.createElement("div");
      margin.className = "field-margin";
      document.body.appendChild(margin);
    }
    return margin;
  };

  const layoutFieldMargin = () => {
    const margin = document.querySelector(".field-margin");
    if (!margin) return;
    const notes = [...margin.querySelectorAll(".line-notes.margin-field")]
      .sort((a, b) => Number(a.dataset.want || 0) - Number(b.dataset.want || 0));
    let cursor = 0;
    for (const note of notes) {
      const top = Math.max(Number(note.dataset.want || 0), cursor);
      note.style.top = top + "px";
      cursor = top + note.offsetHeight + 14;
    }
    margin.style.height = cursor + "px";
    drawFieldLines();
  };

  // No web of leader lines: the margin card carries its own quotation,
  // and the reader's eye stays on the novel.
  const drawFieldLines = () => {
    const existing = document.querySelector(".field-lines");
    if (existing) existing.remove();
  };

  const applyHeatmap = (groups, textElement) => {
    textElement.querySelectorAll(".w.heat-1, .w.heat-2, .w.heat-3, .w.heat-4, .w.heat-5").forEach((word) => {
      word.classList.remove("heat-1", "heat-2", "heat-3", "heat-4", "heat-5");
    });
    const levels = new Map();
    for (const group of groups) {
      for (const comment of group.visible || []) {
        const level = Number(comment.heat?.level || 0);
        if (!level) continue;
        const from = Number(comment.from || 0);
        const to = Number(comment.to || from);
        for (let index = from; index <= to; index += 1) {
          levels.set(index, Math.max(levels.get(index) || 0, level));
        }
      }
    }
    for (const [index, level] of levels) {
      const word = textElement.querySelector('.w[data-i="' + index + '"]');
      if (word) word.classList.add("heat-" + Math.max(1, Math.min(5, level)));
    }
  };

  const renderField = async () => {
    const chapter = text.dataset.chapter || "";
    const unit = text.dataset.unit || "";
    // never rebuild under a reader who is halfway through writing
    const active = document.activeElement;
    if (active && /^(TEXTAREA|INPUT|SELECT)$/.test(active.tagName)) return;
    if (document.querySelector(".line-notes .inline-form, .note-sheet.up")) return;
    const wide = window.matchMedia("(min-width: 861px)").matches;
    const margin = fieldMargin();
    margin.innerHTML = "";
    document.querySelectorAll(".line-notes, .field-done").forEach((el) => el.remove());
    const response = await fetch(
      "/field?book=" + encodeURIComponent(book) + "&chapter=" + encodeURIComponent(chapter) + "&unit=" + encodeURIComponent(unit),
      { credentials: "same-origin" },
    );
    if (!response.ok) {
      body.innerHTML = "<p class='small'>Sign in to see the class's notes on this text.</p>";
      return;
    }
    const data = await response.json();
    const groups = data.groups || [];
    applyHeatmap(groups, text);
    let shown = 0;
    let hidden = 0;

    for (const group of groups) {
      const paragraph =
        text.querySelector('p[data-p="' + group.paragraph + '"]') ||
        (group.visible[0] && text.querySelector('.w[data-i="' + group.visible[0].from + '"]')?.closest("p"));
      if (!paragraph) continue;
      const holder = document.createElement("div");
      holder.className = "line-notes";
      if (group.heat && group.heat.level) {
        holder.insertAdjacentHTML("afterbegin", '<p class="group-heat">' + [1, 2, 3, 4, 5].map((n) => '<i class="' + (n <= Number(group.heat.level) ? "on" : "") + '"></i>').join("") + " paragraph heat " + Number(group.heat.level) + "/5" + (group.heat.overlap ? " 路 " + group.heat.overlap + " overlapping" : "") + "</p>");
      }
      for (const comment of group.visible.slice(0, 2)) {
        holder.appendChild(threadBlock(comment, group));
        shown += 1;
      }
      const more = group.visible.slice(2);
      if (more.length) {
        const details = document.createElement("details");
        details.className = "field-hidden";
        const summary = document.createElement("summary");
        summary.textContent = "show " + more.length + " more note" + (more.length === 1 ? "" : "s");
        details.appendChild(summary);
        for (const comment of more) {
          details.appendChild(threadBlock(comment, group));
          hidden += 1;
        }
        holder.appendChild(details);
      }
      if (group.hidden.length) {
        const details = document.createElement("details");
        details.className = "field-hidden";
        const summary = document.createElement("summary");
        summary.textContent = "show all (" + group.hidden.length + " more)";
        details.appendChild(summary);
        for (const comment of group.hidden) {
          details.appendChild(threadBlock(comment, group));
          hidden += 1;
        }
        holder.appendChild(details);
      }
      if (wide) {
        holder.classList.add("margin-field");
        margin.appendChild(holder);
        const rect = paragraph.getBoundingClientRect();
        holder.dataset.want = String(Math.max(0, rect.top + window.scrollY));
        holder.style.top = holder.dataset.want + "px";
      } else {
        paragraph.after(holder);
      }
    }
    if (wide) {
      if (window.ResizeObserver) {
        if (window.__fieldNoteObserver) window.__fieldNoteObserver.disconnect();
        let fit = 0;
        const observer = new ResizeObserver(() => {
          cancelAnimationFrame(fit);
          fit = requestAnimationFrame(layoutFieldMargin);
        });
        margin.querySelectorAll(".line-notes.margin-field .line-note").forEach((note) => observer.observe(note));
        window.__fieldNoteObserver = observer;
      }
      requestAnimationFrame(layoutFieldMargin);
      if (!window.__fieldMarginResize) {
        window.__fieldMarginResize = true;
        let resizeTimer = 0;
        window.addEventListener("resize", () => {
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(layoutFieldMargin, 160);
        }, { passive: true });
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layoutFieldMargin());
      }
    }

    const note = document.createElement("p");
    note.className = "small field-done";
    note.textContent = shown
      ? shown + " thread" + (shown === 1 ? "" : "s") + " in the field" + (hidden ? " 路 " + hidden + " behind show-all" : "") + "."
      : "Nothing shared on this text yet. When someone shares a note, it appears beside its line.";
    body.innerHTML = "";
    body.appendChild(note);

    const traces = await (await fetch("/traces?book=" + encodeURIComponent(book), { credentials: "same-origin" }).catch(() => null))?.json().catch(() => null);
    if (traces && traces.traces && traces.traces.length) {
      const list = document.createElement("div");
      list.className = "connected";
      list.innerHTML = '<p class="connected-head">Connected from elsewhere</p><ul>' +
        traces.traces.map((trace) => '<li><b>' + esc(trace.fromBook) + (trace.fromUnit ? " 路 " + esc(trace.fromUnit) : "") + "</b> 路 " + esc(rel(trace.relation)) + " 鈥?鈥? + esc((trace.quote || trace.body).slice(0, 110)) + "鈥︹€?<span class='by'>" + esc(trace.by) + "</span></li>").join("") +
        "</ul>";
      body.appendChild(list);
    }
  };

  const renderChat = async (roomKey = book) => {
    const activeChat = document.activeElement;
    if (activeChat && activeChat.closest && activeChat.closest(".chat-form") && /^(INPUT|TEXTAREA)$/.test(activeChat.tagName)) return;
    const draft = body.querySelector(".chat-form input");
    if (draft && draft.value.trim()) return;
    const response = await fetch("/chat?book=" + encodeURIComponent(roomKey), { credentials: "same-origin" });
    if (!response.ok) {
      body.innerHTML = "<p class='small'>Sign in to join the room.</p>";
      return;
    }
    const data = await response.json();
    const messages = data.messages || [];
    const names = (data.people || []).slice().sort((a, b) => b.length - a.length);
    const myName = data.myPenName || "";
    const escRe = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const mentionPattern = names.length
      ? new RegExp("(^|[\\s([{])@(" + names.map(escRe).join("|") + ")(?=[\\s.,!?;:)\\]}]|$)", "g")
      : null;
    const renderText = (text) => {
      let safe = esc(text);
      safe = safe.replace(/\[([^\]]+)\]\((\S+?)\)/g, (whole, label, rawUrl) => {
        const url = rawUrl.replace(/&amp;/g, "&");
        if (!/^\/[a-z0-9][a-z0-9\-/.]*$/i.test(url) && !/^https:\/\/jollimo\.com\//i.test(url)) return whole;
        return '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + label + "</a>";
      });
      if (mentionPattern) {
        safe = safe.replace(mentionPattern, (whole, before, name) => before + '<span class="chat-mention' + (name === myName ? " me" : "") + '">@' + name + "</span>");
      }
      return safe;
    };
    const log = messages
      .map(
        (message) =>
          '<p class="chat-line"><span class="who">' + esc(message.penName) + "</span> " +
          renderText(message.body) + ' <span class="when">' + esc(when(message.created)) + "</span></p>",
      )
      .join("");
    const room = roomKey === "class";
    const peopleOptions = names.map((name) => '<option value="@' + esc(name) + '"></option>').join("");
    body.innerHTML =
      '<div class="chat-log">' + (log || "<p class='small'>" + (room ? "No messages yet. Say something to the class." : "No messages yet. Say something about the book.") + "</p>") + "</div>" +
      '<form class="chat-form"><input name="body" maxlength="280" list="chat-people" placeholder="' + (room ? "Message the class 路 @ a reader 路 link a text" : "Write a message about this book") + '" autocomplete="off"><datalist id="chat-people">' + peopleOptions + '</datalist><button class="ghost small chat-link" type="button">Link text</button><button class="act" type="submit">Send</button><p class="chat-error" role="status"></p></form>';

    const form = body.querySelector(".chat-form");
    const input = form.querySelector("input");
    form.querySelector(".chat-link").addEventListener("click", () => {
      const href = window.prompt("Paste a Jollimo text link, e.g. /frankenstein/chapter-05.html", "/frankenstein/chapter-05.html");
      if (!href) return;
      if (!/^\/[a-z0-9][a-z0-9\-/.]*$/i.test(href) && !/^https:\/\/jollimo\.com\//i.test(href)) {
        form.querySelector(".chat-error").textContent = "That link must be a Jollimo text page.";
        return;
      }
      const label = window.prompt("Link label", "Chapter I") || href;
      const snippet = "[" + label.replace(/[\[\]]/g, "") + "](" + href + ")";
      input.value = (input.value ? input.value + " " : "") + snippet;
      input.focus();
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (!value) return;
      const sendButton = form.querySelector('button[type="submit"]');
      const error = form.querySelector(".chat-error");
      error.textContent = "";
      sendButton.disabled = true;
      sendButton.textContent = "Checking鈥?;
      const payload = new URLSearchParams();
      payload.set("book", roomKey);
      payload.set("body", value);
      const sent = await fetch("/chat", { method: "POST", body: payload, credentials: "same-origin" }).catch(() => null);
      sendButton.disabled = false;
      sendButton.textContent = "Send";
      if (!sent || !sent.ok) {
        const failure = await sent?.json?.().catch(() => null);
        error.textContent = failure?.error || "Not sent. Try again.";
        return;
      }
      input.value = "";
      await renderChat(roomKey);
    });
    const chatLog = body.querySelector(".chat-log");
    if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
  };

  const show = async () => {
    clearInterval(timer);
    if (mode === "wall") {
      // Annotations update after a deliberate action, never on a timer.
      // A periodic rebuild is what made the margin vanish mid-read and mid-write.
      await renderField();
    } else {
      const roomKey = mode === "room" ? "class" : book;
      await renderChat(roomKey);
      timer = setInterval(() => renderChat(roomKey), 7000);
    }
  };

  tabs.forEach((tab) =>
    tab.addEventListener("click", () => {
      tabs.forEach((other) => other.classList.toggle("on", other === tab));
      mode = tab.dataset.tab;
      show();
    }),
  );

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".line-note")) clearAnchor();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") clearAnchor();
  });

  show();
})();
