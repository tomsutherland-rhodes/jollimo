
    (() => {
      if (!(document.body.classList.contains("preview") || document.body.classList.contains("app-live"))) return;
      const reading = document.querySelector(".reading-body");
      const panel = document.querySelector('[data-panel="commentary"]');
      if (!reading || !panel) return;
      const book = reading.dataset.book;
      const chapter = reading.dataset.chapter;
      const unit = reading.dataset.unit;
      fetch("/field?book=" + encodeURIComponent(book) + "&chapter=" + encodeURIComponent(chapter) + "&unit=" + encodeURIComponent(unit), { credentials: "same-origin" })
        .then((response) => response.ok ? response.json() : null)
        .then((data) => {
          const notes = (data?.groups || []).flatMap((group) => group.visible || []).filter((note) => note.tag !== "esl");
          if (!notes.length) return;
          window.__liveFieldNotes = notes;
          panel.querySelectorAll(".note-card, .more-notes, .empty, .teacher-prompt").forEach((node) => node.remove());
          const list = document.createElement("div");
          list.className = "live-field-list";
          for (const note of notes) {
            const card = document.createElement("article");
            card.className = "note-card live note-open";
            card.classList.toggle("teacher", note.role === "teacher");
            card.classList.toggle("teacher", note.role === "teacher");
            card.dataset.thread = note.id;
            card.dataset.quote = note.quote || "";
            card.dataset.body = note.body || "";
            card.dataset.author = note.penName || "a reader";
            card.dataset.role = note.role || "pupil";
            card.dataset.tag = note.tag || "note";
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
            meta.textContent = (note.penName || "a reader") + " · " + (note.tag || "note") + (note.pin ? " · teacher prompt" : "");
            attachWeekBadge(meta, note);
            if (note.quote) card.append(quote);
            card.append(body, meta);
            list.append(card);
          }
          panel.append(list);
          for (const note of notes) {
            const from = Number(note.from) || 0;
            const to = Number(note.to) || from;
            for (let i = from; i <= to; i += 1) document.querySelector(`.reading-body .word[data-i="${i}"]`)?.classList.add("noted");
          }
          const heading = document.querySelector("#margin-notes > h2");
          if (heading) heading.textContent = "Class field · " + notes.length + " notes";
          const tabCount = document.querySelector('[data-mode="commentary"] span');
          if (tabCount) tabCount.textContent = String(notes.length);
          const live = document.createElement("p");
          live.className = "live-field-status";
          live.textContent = "Live staging field · read-only in the preview";
          panel.prepend(live);
        })
        .catch(() => {});
    })();
  