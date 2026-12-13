
    const escapeText = (value) => String(value).replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));
    const mentionHtml = (value) => escapeText(value).replace(
      /(^|[\s([{])@([A-Z][A-Za-z0-9'’\-]*(?:\s+[A-Z][A-Za-z0-9'’\-]*){0,2})/g,
      (whole, before, name) => before + '<span class="reader-mention">@' + name + "</span>",
    );
    window.__jollimoMentionHtml = mentionHtml;
    {
      const lazyBody = document.querySelector("[data-lazy-words]");
      if (lazyBody) {
        let index = 0;
        const walker = document.createTreeWalker(lazyBody, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        for (const node of nodes) {
          if (!/\S/.test(node.nodeValue || "")) continue;
          const fragment = document.createDocumentFragment();
          for (const token of node.nodeValue.split(/(\s+)/)) {
            if (!token) continue;
            if (/^\s+$/.test(token)) {
              fragment.append(document.createTextNode(token));
            } else {
              const span = document.createElement("span");
              span.className = "word";
              span.dataset.i = String(index++);
              span.textContent = token;
              fragment.append(span);
            }
          }
          node.parentNode.replaceChild(fragment, node);
        }
      }
    }
    const findInput = document.querySelector("[data-find-input]");
    const findCount = document.querySelector("[data-find-count]");
    const findPrev = document.querySelector("[data-find-prev]");
    const findNext = document.querySelector("[data-find-next]");
    const findClear = document.querySelector("[data-find-clear]");
    let findRanges = [];
    let findIndex = 0;
    let findTimer = null;

    const clearFind = () => {
      findRanges = [];
      findIndex = 0;
      if (window.CSS?.highlights) {
        CSS.highlights.delete("find");
        CSS.highlights.delete("find-active");
      }
      if (findCount) findCount.textContent = "";
    };

    const findMatches = (query) => {
      const body = document.querySelector(".reading-body");
      if (!body || !query) return [];
      const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let text = "";
      let node;
      while ((node = walker.nextNode())) {
        if (!node.nodeValue) continue;
        nodes.push({ node, start: text.length, end: text.length + node.nodeValue.length });
        text += node.nodeValue;
      }
      const haystack = text.toLowerCase();
      const needle = query.toLowerCase();
      const ranges = [];
      let from = 0;
      let at = 0;
      while ((at = haystack.indexOf(needle, from)) !== -1 && ranges.length < 1000) {
        const end = at + needle.length;
        const pieces = [];
        for (const record of nodes) {
          const start = Math.max(at, record.start);
          const stop = Math.min(end, record.end);
          if (start < stop) pieces.push({ node: record.node, start: start - record.start, end: stop - record.start });
        }
        if (pieces.length) {
          const range = document.createRange();
          range.setStart(pieces[0].node, pieces[0].start);
          range.setEnd(pieces[pieces.length - 1].node, pieces[pieces.length - 1].end);
          ranges.push(range);
        }
        from = at + Math.max(1, needle.length);
      }
      return ranges;
    };

    const showFind = () => {
      if (!findCount) return;
      if (!findRanges.length) {
        findCount.textContent = findInput?.value.trim() ? "no matches" : "";
        return;
      }
      findCount.textContent = (findIndex + 1) + " / " + findRanges.length;
    };

    const paintFind = () => {
      if (!window.CSS?.highlights || !window.Highlight) {
        showFind();
        return;
      }
      CSS.highlights.delete("find");
      CSS.highlights.delete("find-active");
      if (findRanges.length) {
        CSS.highlights.set("find", new Highlight(...findRanges));
        if (findRanges[findIndex]) CSS.highlights.set("find-active", new Highlight(findRanges[findIndex]));
      }
      showFind();
    };

    const scrollToFind = () => {
      const range = findRanges[findIndex];
      if (!range) return;
      const rect = range.getBoundingClientRect();
      if (!rect) return;
      window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - window.innerHeight * 0.3), behavior: "smooth" });
    };

    const runFind = () => {
      if (!findInput) return;
      const query = findInput.value.trim();
      if (!query) { clearFind(); return; }
      findRanges = findMatches(query);
      findIndex = 0;
      paintFind();
      if (findRanges.length) scrollToFind();
    };

    if (findInput) {
      findInput.addEventListener("input", () => {
        clearTimeout(findTimer);
        findTimer = setTimeout(runFind, 120);
      });
      findInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          if (!findRanges.length) return;
          findIndex = (findIndex + (event.shiftKey ? -1 : 1) + findRanges.length) % findRanges.length;
          paintFind();
          scrollToFind();
        }
        if (event.key === "Escape") {
          findInput.value = "";
          clearFind();
          findInput.blur();
        }
      });
      findNext?.addEventListener("click", () => {
        if (!findRanges.length) return;
        findIndex = (findIndex + 1) % findRanges.length;
        paintFind();
        scrollToFind();
      });
      findPrev?.addEventListener("click", () => {
        if (!findRanges.length) return;
        findIndex = (findIndex - 1 + findRanges.length) % findRanges.length;
        paintFind();
        scrollToFind();
      });
      findClear?.addEventListener("click", () => {
        findInput.value = "";
        clearFind();
        findInput.focus();
      });
    }

    const form = document.getElementById("local-note-form");
    const pop = document.getElementById("composer-pop");
    const popForm = document.getElementById("composer-pop-form");
    const popAnchor = pop?.querySelector("[data-pop-anchor]");
    const popStatus = pop?.querySelector("[data-pop-status]");
    if (pop) {
      pop.addEventListener("click", (event) => { if (event.target === pop) pop.close(); });
      pop.querySelectorAll("[data-pop-close]").forEach((button) => button.addEventListener("click", () => pop.close()));
    }
    if (popForm) {
      popForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const body = popForm.querySelector("textarea").value.trim();
        if (!body) return;
        const reading = document.querySelector(".reading-body");
        const lens = popForm.querySelector("select").value;
        const button = popForm.querySelector('button[type="submit"]');
        button.disabled = true;
        popStatus.textContent = "saving…";
        try {
          const payload = new URLSearchParams({
            book: reading?.dataset.book || "",
            chapter: reading?.dataset.chapter || "",
            unit: reading?.dataset.unit || "",
            from: pop.dataset.from || "0",
            to: pop.dataset.to || "0",
            quote: pop.dataset.quote || "",
            body,
            tag: lens || "observation",
            shared: "yes",
            pasted: "0",
          });
          const response = await fetch("/note", { method: "POST", body: payload, credentials: "same-origin" });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.error || "save failed");
          popStatus.textContent = "saved to staging";
          pop.close();
          setTimeout(() => location.reload(), 350);
        } catch (error) {
          popStatus.textContent = error.message;
          button.disabled = false;
        }
      });
    }

    const selectionTool = document.getElementById("selection-tool");
    const selectionButton = selectionTool?.querySelector("[data-selection-highlight]");
    const selectionClaim = selectionTool?.querySelector("[data-selection-claim]");
    const selectionAssign = document.createElement("a");
    selectionAssign.className = "selection-assign";
    selectionAssign.textContent = "Set as class reading";
    selectionAssign.hidden = true;
    selectionTool?.append(selectionAssign);
    let isSteward = false;
    let linkDraft = null;
    try { linkDraft = JSON.parse(sessionStorage.getItem("jollimo-intertext-draft") || "null"); } catch (error) {}
    const linkingMode = new URLSearchParams(location.search).get("link") === "1" && Boolean(linkDraft?.quote);
    const linkAction = document.createElement("a");
    linkAction.className = "selection-link";
    linkAction.textContent = linkingMode ? "Link these passages" : "Link to another text";
    linkAction.hidden = true;
    linkAction.href = "#";
    selectionTool?.append(linkAction);
    const updateSelectionAssign = () => {
      if (!selectionAssign || !isSteward || !selectionAnchor) return;
      const reading = document.querySelector(".reading-body");
      const params = new URLSearchParams({
        view: "reading",
        set: [reading?.dataset.book || "", reading?.dataset.unit || ""].join("::"),
        passage: selectionAnchor.text.slice(0, 500),
      });
      selectionAssign.href = "/console?" + params.toString() + "#set-reading";
      selectionAssign.hidden = false;
    };
    fetch("/me", { credentials: "same-origin" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        isSteward = data?.role === "teacher";
        if (isSteward) updateSelectionAssign();
      })
      .catch(() => {});
    let selectionAnchor = null;

    const intertextBanner = document.createElement("div");
    intertextBanner.className = "intertext-link-banner";
    intertextBanner.hidden = true;
    document.body.appendChild(intertextBanner);

    const intertextComposer = document.createElement("section");
    intertextComposer.className = "intertext-composer";
    intertextComposer.hidden = true;
    intertextComposer.innerHTML = `
      <h2>Link these passages.</h2>
      <p>Source: <strong data-source-title></strong></p>
      <blockquote data-source-quote></blockquote>
      <p>Target: <strong data-target-title></strong></p>
      <blockquote data-target-quote></blockquote>
      <label>Relation
        <select data-link-relation>
          <option value="echo">echo</option>
          <option value="source">source</option>
          <option value="answer">answer</option>
          <option value="translation">translation</option>
          <option value="adaptation">adaptation</option>
        </select>
      </label>
      <label>Evidence
        <textarea data-link-evidence maxlength="1000" placeholder="What connects them? Name the phrase, image, argument or form." required></textarea>
      </label>
      <div class="row"><button class="act" type="button" data-link-publish>Publish link</button><button class="pill" type="button" data-link-cancel>Cancel</button><span class="status" data-link-status></span></div>`;
    document.body.appendChild(intertextComposer);

    const sourceTitle = () => {
      if (!linkDraft) return "";
      const book = linkDraft.book || "";
      const unit = String(linkDraft.unit || "").split("::");
      return `${book}${unit[2] ? ` · ${unit[2]}` : ""}`;
    };
    const sourceBook = () => String(linkDraft?.unit || "").split("::")[0] || linkDraft?.book || "";
    const sourceUnit = () => String(linkDraft?.unit || "");
    const updateIntertextBanner = () => {
      if (!linkingMode || !linkDraft) return;
      intertextBanner.hidden = false;
      const safe = (value) => String(value || "").replace(/[<>&"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[char]));
      intertextBanner.innerHTML = `<strong>Linking from:</strong> “${safe(String(linkDraft.quote || "").slice(0, 120))}${String(linkDraft.quote || "").length > 120 ? "…" : ""}”<br><span>Now select the passage it connects to.</span>`;
    };
    const openIntertextComposer = () => {
      if (!linkingMode || !linkDraft || !selectionAnchor) return;
      intertextComposer.querySelector("[data-source-title]").textContent = sourceTitle();
      intertextComposer.querySelector("[data-source-quote]").textContent = `“${linkDraft.quote}”`;
      intertextComposer.querySelector("[data-target-title]").textContent = `${selectionAnchor.book} · ${selectionAnchor.chapter || ""}`;
      intertextComposer.querySelector("[data-target-quote]").textContent = `“${selectionAnchor.text}”`;
      intertextComposer.querySelector("[data-link-status]").textContent = "";
      intertextComposer.hidden = false;
      selectionTool.hidden = true;
      intertextComposer.querySelector("[data-link-evidence]").focus();
    };
    intertextBanner.addEventListener("click", () => { intertextBanner.hidden = true; });
    intertextComposer.querySelector("[data-link-cancel]").addEventListener("click", () => { intertextComposer.hidden = true; });
    const publishIntertext = async () => {
      if (!linkDraft || !selectionAnchor) return;
      const status = intertextComposer.querySelector("[data-link-status]");
      const evidence = intertextComposer.querySelector("[data-link-evidence]").value.trim();
      if (evidence.length < 20) { status.textContent = "Name the evidence in at least one sentence."; return; }
      status.textContent = "Publishing…";
      const payload = new URLSearchParams({
        source: JSON.stringify(linkDraft),
        target: JSON.stringify({
          book: selectionAnchor.book,
          unit: `${selectionAnchor.book}::${selectionAnchor.chapter || ""}::${selectionAnchor.unit || ""}`,
          from: Number(selectionAnchor.from),
          to: Number(selectionAnchor.to),
          quote: selectionAnchor.text,
        }),
        relation: intertextComposer.querySelector("[data-link-relation]").value,
        evidence,
      });
      const response = await fetch("/intertext-create", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/x-www-form-urlencoded" }, body: payload });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { status.textContent = data.error || "Could not publish that link."; return; }
      try { sessionStorage.removeItem("jollimo-intertext-draft"); } catch (error) {}
      window.location.assign("/intertext?id=" + encodeURIComponent(data.id));
    };
    document.addEventListener("click", (event) => {
      if (event.target.closest && event.target.closest("[data-link-publish]")) publishIntertext();
    });
    updateIntertextBanner();

    const hideSelectionTool = () => {
      if (selectionTool) selectionTool.hidden = true;
    };

    const captureSelection = () => {
      if (!selectionTool) return;
      const selection = window.getSelection();
      const reading = document.querySelector(".reading-body");
      if (!selection || selection.isCollapsed || !selection.rangeCount || !reading) { hideSelectionTool(); return; }
      const range = selection.getRangeAt(0);
      if (!reading.contains(range.commonAncestorContainer)) { hideSelectionTool(); return; }
      const words = [...reading.querySelectorAll(".word")].filter((word) => range.intersectsNode(word));
      const text = selection.toString().replace(/\s+/g, " ").trim();
      if (!words.length || !text) { hideSelectionTool(); return; }
      const rect = range.getBoundingClientRect();
      selectionAnchor = {
        from: words[0].dataset.i || "0",
        to: words[words.length - 1].dataset.i || "0",
        text: text.slice(0, 300),
        book: reading.dataset.book || "",
        chapter: reading.dataset.chapter || "",
        unit: reading.dataset.unit || "",
      };
      if (selectionClaim) {
        const reading = document.querySelector(".reading-body");
        const params = new URLSearchParams({
          book: reading?.dataset.book || "",
          chapter: reading?.dataset.chapter || "",
          unit: [reading?.dataset.book || "", reading?.dataset.chapter || "", reading?.dataset.unit || ""].join("::"),
          from: selectionAnchor.from,
          to: selectionAnchor.to,
          quote: selectionAnchor.text,
        });
        const challengeId = new URLSearchParams(location.search).get("challenge");
        if (challengeId) params.set("challenge", challengeId);
        selectionClaim.href = "/claims?" + params.toString();
      }
      if (selectionAssign && isSteward) {
        updateSelectionAssign();
      }
      if (linkAction) linkAction.hidden = false;
      selectionTool.hidden = false;
      const width = 210;
      const left = Math.min(Math.max(rect.left + rect.width / 2, width / 2 + 8), window.innerWidth - width / 2 - 8);
      selectionTool.style.left = left + "px";
      selectionTool.style.top = Math.max(52, rect.top - 2) + "px";
    };

    if (selectionTool && selectionButton) {
      linkAction.addEventListener("click", (event) => {
        event.preventDefault();
        if (!selectionAnchor) return;
        if (linkingMode) { openIntertextComposer(); return; }
        const draft = {
          book: selectionAnchor.book,
          unit: `${selectionAnchor.book}::${selectionAnchor.chapter || ""}::${selectionAnchor.unit || ""}`,
          from: Number(selectionAnchor.from),
          to: Number(selectionAnchor.to),
          quote: selectionAnchor.text,
        };
        try { sessionStorage.setItem("jollimo-intertext-draft", JSON.stringify(draft)); } catch (error) {}
        location.href = "/intertext";
      });
      selectionButton.addEventListener("mousedown", (event) => event.preventDefault());
      selectionButton.addEventListener("click", () => {
        if (!selectionAnchor) return;
        pop.dataset.from = selectionAnchor.from;
        pop.dataset.to = selectionAnchor.to;
        pop.dataset.quote = selectionAnchor.text;
        popAnchor.textContent = "Highlighted: “" + selectionAnchor.text.slice(0, 110) + (selectionAnchor.text.length > 110 ? "…" : "") + "”";
        popForm.reset();
        popStatus.textContent = "";
        hideSelectionTool();
        window.getSelection()?.removeAllRanges();
        pop.showModal();
        popForm.querySelector("textarea").focus();
      });
      document.addEventListener("mouseup", () => window.setTimeout(captureSelection, 20));
      document.addEventListener("touchend", () => window.setTimeout(captureSelection, 260));
      let selectionTimer = 0;
      document.addEventListener("selectionchange", () => {
        window.clearTimeout(selectionTimer);
        selectionTimer = window.setTimeout(captureSelection, 180);
      });
      document.addEventListener("scroll", hideSelectionTool, true);
      window.addEventListener("resize", hideSelectionTool);
    }

    // Links made by readers, shown beside the passage that carries them.
    {
      const reading = document.querySelector(".reading-body");
      if (reading) {
        const book = reading.dataset.book || "";
        const chapter = reading.dataset.chapter || "";
        const unitTitle = reading.dataset.unit || "";
        const unit = `${book}::${chapter}::${unitTitle}`;
        fetch("/intertext-links?book=" + encodeURIComponent(book) + "&unit=" + encodeURIComponent(unit), { credentials: "same-origin" })
          .then((response) => response.ok ? response.json() : null)
          .then((data) => {
            if (!data || !Array.isArray(data.links) || !data.links.length) return;
            const section = document.createElement("section");
            section.className = "intertext-links-panel";
            const head = document.createElement("p");
            head.className = "k";
            head.textContent = "linked passages · " + data.links.length;
            section.appendChild(head);
            const list = document.createElement("ul");
            data.links.forEach((link) => {
              const item = document.createElement("li");
              const quote = document.createElement("blockquote");
              quote.textContent = `“${link.quote}”`;
              const meta = document.createElement("p");
              meta.className = "small";
              meta.textContent = `${link.relation} → ${link.otherTitle}${link.penName ? ` · ${link.penName}` : ""}`;
              const other = document.createElement("p");
              other.className = "small";
              other.textContent = `“${String(link.otherQuote || "").slice(0, 150)}${String(link.otherQuote || "").length > 150 ? "…" : ""}”`;
              const open = document.createElement("a");
              open.href = link.href;
              open.className = "pill";
              open.textContent = "See the link →";
              item.append(quote, meta, other, open);
              list.appendChild(item);
            });
            section.appendChild(list);
            reading.after(section);
          })
          .catch(() => {});
      }
    }

    // A single red thread from the clicked margin note back to its word range.
    {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "anchor-line");
      svg.setAttribute("aria-hidden", "true");
      document.body.appendChild(svg);
      let active = null;

      const clear = () => {
        svg.replaceChildren();
        if (active) active.classList.remove("anchor-active");
        active = null;
      };

      const anchorWords = (card) => {
        const words = [...document.querySelectorAll(".reading-body .word")];
        if (!words.length) return [];
        const hasFrom = card.dataset.from !== undefined;
        let from = hasFrom ? Number(card.dataset.from) : -1;
        let to = Number(card.dataset.to || from);
        if (!Number.isFinite(from) || from < 0 || !words[from]) {
          const quote = String(card.dataset.quote || "").trim().toLowerCase();
          if (!quote) return [];
          const index = words.findIndex((word) => quote.includes(String(word.textContent || "").trim().toLowerCase()) && String(word.textContent || "").trim());
          if (index < 0) return [];
          from = index;
          to = index;
          const quoteWords = quote.split(/\s+/).filter(Boolean);
          let cursor = index;
          for (const token of quoteWords.slice(1)) {
            const next = words[cursor + 1];
            if (!next || !String(next.textContent || "").toLowerCase().includes(token.replace(/[^a-z0-9'-]/g, ""))) break;
            cursor += 1;
          }
          to = cursor;
        }
        return [words[from], words[Math.max(from, Math.min(to, words.length - 1))]];
      };

      const draw = (card) => {
        const range = anchorWords(card);
        if (!range.length) return;
        const cardRect = card.getBoundingClientRect();
        const start = range[0].getBoundingClientRect();
        const end = range[range.length - 1].getBoundingClientRect();
        if (cardRect.bottom < 0 || cardRect.top > innerHeight || start.bottom < 0 || start.top > innerHeight || end.bottom < 0 || end.top > innerHeight) return;
        svg.setAttribute("viewBox", `0 0 ${innerWidth} ${innerHeight}`);
        svg.setAttribute("width", String(innerWidth));
        svg.setAttribute("height", String(innerHeight));
        const sx = cardRect.left - 3;
        const sy = cardRect.top + Math.min(30, cardRect.height / 2);
        const ex = Math.min(innerWidth - 8, end.right + 5);
        const ey = end.top + end.height / 2;
        const bend = Math.max(34, Math.abs(sx - ex) * 0.42);
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", `M ${sx} ${sy} C ${sx - bend} ${sy}, ${ex + bend} ${ey}, ${ex} ${ey}`);
        const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        dot.setAttribute("cx", String(ex));
        dot.setAttribute("cy", String(ey));
        dot.setAttribute("r", "3.2");
        svg.replaceChildren(path, dot);
        const length = path.getTotalLength();
        if (length) {
          path.style.strokeDasharray = String(length);
          path.style.strokeDashoffset = String(length);
          path.style.animation = "none";
          void path.getBoundingClientRect();
          if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            path.style.strokeDashoffset = "0";
          } else {
            path.style.animation = "anchor-draw .34s ease forwards";
          }
        }
        if (active) active.classList.remove("anchor-active");
        active = card;
        active.classList.add("anchor-active");
      };

      document.addEventListener("click", (event) => {
        const card = event.target.closest?.(".margin-notes [data-thread]");
        if (!card) { clear(); return; }
        if (event.target.closest("button, a, input, textarea, select, summary")) return;
        if (card === active) { clear(); return; }
        const target = card;
        requestAnimationFrame(() => { if (target.isConnected) draw(target); });
      }, true);
      window.addEventListener("scroll", clear, true);
      window.addEventListener("resize", clear);
      document.addEventListener("keydown", (event) => { if (event.key === "Escape") clear(); });
    }

    if (form) {
      if ((document.body.classList.contains("preview") || document.body.classList.contains("app-live"))) {
        for (const word of document.querySelectorAll(".reading-body .word")) {
          word.classList.add("anchorable");
          word.addEventListener("click", async () => {
            const activeSelection = window.getSelection();
            if (activeSelection && !activeSelection.isCollapsed && activeSelection.toString().trim()) return;
            if (structureKind && structurePanel) {
              const reading = document.querySelector(".reading-body");
              structureStatus.textContent = "saving " + (structureLabels[structureKind] || structureKind) + "…";
              const payload = new URLSearchParams({
                book: reading?.dataset.book || "",
                chapter: reading?.dataset.chapter || "",
                unit: reading?.dataset.unit || "",
                kind: structureKind,
                from: word.dataset.i || "0",
                to: word.dataset.i || "0",
                quote: word.textContent.trim(),
                label: "",
              });
              const response = await fetch("/structure", { method: "POST", body: payload, credentials: "same-origin" });
              const data = await response.json().catch(() => ({}));
              if (!response.ok) {
                structureStatus.textContent = data.error || "could not save structure mark";
                return;
              }
              structureStatus.textContent = (structureLabels[structureKind] || structureKind) + " marked.";
              structureKind = "";
              structureButtons.forEach((candidate) => candidate.classList.remove("on"));
              await loadStructure();
              return;
            }
            document.querySelectorAll(".reading-body .word.selected").forEach((node) => node.classList.remove("selected"));
            word.classList.add("selected");
            form.dataset.from = word.dataset.i || "0";
            form.dataset.to = word.dataset.i || "0";
            form.dataset.quote = word.textContent.trim();
            const anchor = form.querySelector("[data-anchor]");
            if (anchor) anchor.textContent = "Anchored to “" + word.textContent.trim() + "”";
            if (pop && popForm) {
              pop.dataset.from = word.dataset.i || "0";
              pop.dataset.to = word.dataset.i || "0";
              pop.dataset.quote = word.textContent.trim();
              popAnchor.textContent = "Anchored to “" + word.textContent.trim() + "”";
              popForm.reset();
              popStatus.textContent = "";
              pop.showModal();
              popForm.querySelector("textarea").focus();
              return;
            }
            form.querySelector("textarea").focus();
            form.scrollIntoView({ behavior: "smooth", block: "center" });
          });
        }
      }
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const status = form.querySelector("[data-status]");
        const body = form.querySelector("textarea").value.trim();
        const lens = form.querySelector('[name="lens"]').value;
        if (!body) return;
        status.textContent = "saving…";
        try {
          if ((document.body.classList.contains("preview") || document.body.classList.contains("app-live"))) {
            const reading = document.querySelector(".reading-body");
            const payload = new URLSearchParams({
              book: reading?.dataset.book || form.dataset.book,
              chapter: reading?.dataset.chapter || form.dataset.chapter,
              unit: reading?.dataset.unit || "",
              from: form.dataset.from || "0",
              to: form.dataset.to || "2",
              quote: form.dataset.quote || "",
              body,
              tag: lens || "observation",
              shared: "yes",
              pasted: "0",
            });
            const response = await fetch("/note", { method: "POST", body: payload, credentials: "same-origin" });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || "staging save failed");
            status.textContent = "saved to staging · reloading…";
            setTimeout(() => location.reload(), 450);
            return;
          }
          const response = await fetch("http://127.0.0.1:4322/api/notes", {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ book: form.dataset.book, chapter: Number(form.dataset.chapter), body, from: 0, to: 2, tag: lens || "commentary" }),
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "local save failed");
          const card = document.createElement("article");
          card.className = "note-card local note-open";
          if (data.note?.id) {
            card.dataset.thread = data.note.id;
            card.dataset.from = String(data.note.from_word ?? 0);
            card.dataset.to = String(data.note.to_word ?? data.note.from_word ?? 0);
            card.dataset.body = body;
            card.dataset.quote = data.note.quote || "";
            card.dataset.author = "local tester";
            card.dataset.role = "pupil";
            card.dataset.tag = data.note?.tag || lens || "commentary";
            card.tabIndex = 0;
            card.setAttribute("role", "button");
            card.setAttribute("aria-label", `Open thread: ${body}`);
          }
          const text = document.createElement("p");
          text.className = "note-body";
          text.textContent = body;
          const meta = document.createElement("p");
          meta.className = "note-meta";
          meta.textContent = `local tester · ${data.note?.tag || lens || "commentary"}`;
          card.append(text, meta);
          form.before(card);
          form.reset();
          status.textContent = "saved · open a thread to reply";
        } catch (error) {
          status.textContent = error.message;
        }
      });
    }
    const API = "http://127.0.0.1:4322";
    const previewOnly = (document.body.classList.contains("preview") || document.body.classList.contains("app-live"));

    // The reply/vote gates read from the same per-leaf reading rows as the legacy reader.
    // Keep the heartbeat here so reading in the new app actually qualifies.
    {
      const reading = document.querySelector(".reading-body");
      if (reading) {
        let visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
        const sendBeat = async () => {
          if (!visibleSince) return;
          const elapsed = (Date.now() - visibleSince) / 1000;
          visibleSince = Date.now();
          if (elapsed < 1) return;
          try {
            const payload = new URLSearchParams({
              book: reading.dataset.book || "",
              chapter: reading.dataset.chapter || "",
              unit: reading.dataset.unit || "",
              leaf: "0",
              words: String(document.querySelectorAll(".reading-body .word").length),
              elapsed: String(elapsed),
            });
            await fetch(previewOnly ? "/beat" : `${API}/api/beat`, {
              method: "POST",
              body: payload,
              credentials: "same-origin",
            });
          } catch {}
        };
        window.setInterval(sendBeat, 5000);
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "hidden") {
            sendBeat();
            visibleSince = 0;
          } else {
            visibleSince = Date.now();
          }
        });
      }
    }

    const setQuery = (name, value, mode = "replace") => {
      const url = new URL(location.href);
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
      const next = url.pathname + url.search + url.hash;
      if (next !== location.pathname + location.search + location.hash) history[mode === "push" ? "pushState" : "replaceState"](history.state, "", next);
    };
    const modes = [...document.querySelectorAll(".margin-mode")];
    const panels = [...document.querySelectorAll(".margin-panel")];
    const marginStatus = document.getElementById("margin-status");
    const definitionList = document.getElementById("definition-list");
    const definitionCount = document.getElementById("definition-count");
    const definitionForm = document.getElementById("definition-form");
    const definitionStatus = definitionForm?.querySelector("[data-definition-status]");
    if (definitionForm && document.body.classList.contains("app-live")) {
      fetch("/me", { credentials: "same-origin" })
        .then((response) => {
          if (response.status !== 401) return;
          const submit = definitionForm.querySelector('button[type="submit"]');
          if (submit) submit.disabled = true;
          if (definitionStatus) definitionStatus.textContent = "Sign in to add a gloss.";
        })
        .catch(() => {});
    }
    const structurePanel = document.getElementById("structure-panel");
    const structureList = document.getElementById("structure-list");
    const structureCount = document.getElementById("structure-count");
    const structureStatus = document.querySelector("[data-structure-status]");
    const structureButtons = [...document.querySelectorAll("[data-structure-kind]")];
    const structureTab = document.getElementById("structure-tab");
    let structureKind = "";
    let allDefinitions = [];
    let glossLanguage = "en";
    let eslLayer = true;
    let glowWindow = "all";
    const glowWindowButtons = [...document.querySelectorAll("[data-glow-window]")];
    let activeGloss = null;
    const glossPop = document.getElementById("gloss-pop");
    const glossPopWord = glossPop?.querySelector("[data-gloss-word]");
    const glossPopBody = glossPop?.querySelector("[data-gloss-body]");
    const glossPopScore = glossPop?.querySelector("[data-gloss-score]");
    const glossPopAuthor = glossPop?.querySelector("[data-gloss-author]");
    const glossDebateLink = glossPop?.querySelector("[data-gloss-debate]");
    const glossLanguageButtons = [...document.querySelectorAll("[data-gloss-language]")];
    const glowBoard = document.getElementById("gloss-glow-board");
    const glowNote = document.getElementById("gloss-glow-note");

    const languageName = (value) => value === "zh" ? "中文" : "English";

    const voteGloss = async (definition, value) => {
      const before = Number(definition.score) || 0;
      const response = await fetch("/definition-vote", {
        method: "POST",
        credentials: "same-origin",
        body: new URLSearchParams({ id: definition.id, value: String(value) }),
      });
      if (!response.ok) return;
      const data = await response.json();
      definition.score = Number(data.score) || 0;
      definition.myVote = Number(data.myVote) || 0;
      renderDefinitions(allDefinitions);
      renderGlowBoard(allDefinitions, definition.id);
      if (glowWindow === "week") loadGlow();
      if (glowNote && before < 3 && Number(definition.score) >= 3) {
        glowNote.hidden = false;
        glowNote.textContent = `“${cleanWord(definition.word)}” is glowing.`;
        glowNote.classList.add("just-glowed");
        setTimeout(() => glowNote.classList.remove("just-glowed"), 2400);
      }
      if (activeGloss?.id === definition.id) showGloss(definition);
    };

    const cleanWord = (value) => String(value || "").normalize("NFKC").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, "").replace(/\s+/g, " ").trim();

    const definitionCard = (definition) => {
      const card = document.createElement("article");
      card.className = "definition-card";
      card.dataset.language = definition.language || "en";
      const head = document.createElement("div");
      head.className = "definition-head";
      const word = document.createElement("strong");
      word.className = "definition-word";
      word.textContent = cleanWord(definition.word);
      const language = document.createElement("span");
      language.className = "definition-level";
      language.textContent = languageName(definition.language);
      head.append(word, language);
      const body = document.createElement("p");
      body.className = "definition-body";
      body.textContent = definition.body;
      const quote = document.createElement("p");
      quote.className = "definition-quote";
      quote.textContent = definition.quote ? `“${definition.quote}”` : "";
      const meta = document.createElement("p");
      meta.className = "definition-meta";
      meta.textContent = `${definition.penName || "a reader"} · ${definition.score || 0} points`;
      const votes = document.createElement("div");
      votes.className = "definition-votes";
      for (const value of [1, -1]) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = value === 1 ? "▲" : "▼";
        button.className = definition.myVote === value ? "on" : "";
        button.setAttribute("aria-label", value === 1 ? "Upvote gloss" : "Downvote gloss");
        button.addEventListener("click", (event) => { event.stopPropagation(); voteGloss(definition, value); });
        votes.append(button);
      }
      card.append(head, body);
      if (definition.quote) card.append(quote);
      card.append(meta, votes);
      return card;
    };

    const renderGlowBoard = (definitions, pulseId = "") => {
      if (!glowBoard) return;
      const scoreOf = (definition) => Number(glowWindow === "week" ? definition.weeklyScore : definition.score) || 0;
      const ranked = [...definitions]
        .filter((definition) => scoreOf(definition) > 0)
        .sort((a, b) => scoreOf(b) - scoreOf(a) || String(a.word).localeCompare(String(b.word)))
        .slice(0, 5);
      glowBoard.replaceChildren();
      if (!ranked.length) {
        if (glowNote) {
          glowNote.hidden = false;
          glowNote.textContent = glowWindow === "week"
            ? "No glows this week yet. Vote a gloss above 3 points to light one up."
            : "No glows yet. Vote a gloss above 3 points to make it glow.";
        }
        return;
      }
      const anyGlowing = ranked.some((definition) => scoreOf(definition) >= 3);
      if (glowNote) {
        glowNote.hidden = anyGlowing;
        if (!anyGlowing) glowNote.textContent = glowWindow === "week" ? "This week: 3 points lights one up." : "No glow yet — 3 points lights one up.";
      }
      ranked.forEach((definition, index) => {
        const card = document.createElement("article");
        const score = scoreOf(definition);
        card.className = "glow-card" + (score >= 3 ? " is-glowing" : "") + (definition.id === pulseId ? " pulse" : "");
        const top = document.createElement("div");
        top.className = "glow-card-top";
        const rank = document.createElement("span");
        rank.className = "glow-rank";
        rank.textContent = String(index + 1).padStart(2, "0");
        const language = document.createElement("span");
        language.className = "glow-language";
        language.textContent = languageName(definition.language);
        top.append(rank, language);
        const word = document.createElement("p");
        word.className = "glow-word";
        word.textContent = cleanWord(definition.word);
        const body = document.createElement("p");
        body.className = "glow-body";
        body.textContent = definition.body;
        const meta = document.createElement("p");
        meta.className = "glow-meta";
        meta.textContent = `${definition.penName || "a reader"} · `;
        const points = document.createElement("strong");
        points.className = "glow-score";
        points.textContent = `${score} ${score === 1 ? "point" : "points"}${glowWindow === "week" ? " this week" : ""}`;
        meta.append(points);
        card.append(top, word, body, meta);
        glowBoard.append(card);
      });
    };

    const renderGlosses = () => {
      for (const node of document.querySelectorAll(".interlinear-gloss")) node.remove();
      for (const node of document.querySelectorAll(".reading-body .word.has-gloss")) node.classList.remove("has-gloss");
      document.querySelector(".reading-body")?.classList.remove("with-glosses");
      if (!eslLayer) return;
      const best = new Map();
      for (const definition of [...allDefinitions].sort((a, b) => (b.score || 0) - (a.score || 0))) {
        if (definition.language !== glossLanguage) continue;
        const key = cleanWord(definition.word).toLowerCase();
        if (key && !best.has(key)) best.set(key, definition);
      }
      let placed = 0;
      for (const [word, definition] of best) {
        const node = [...document.querySelectorAll(".reading-body .word")].find((candidate) => candidate.textContent.trim().toLowerCase().replace(/[^a-z'-]/g, "") === word.replace(/[^a-z'-]/g, ""));
        if (!node) continue;
        node.classList.add("has-gloss");
        const gloss = document.createElement("span");
        gloss.className = "interlinear-gloss";
        gloss.textContent = definition.body;
        gloss.addEventListener("click", (event) => { event.stopPropagation(); showGloss(definition, node); });
        node.append(gloss);
        placed += 1;
      }
      document.querySelector(".reading-body")?.classList.toggle("with-glosses", placed > 0);
    };

    const showGloss = (definition, anchor) => {
      if (!glossPop) return;
      activeGloss = definition;
      glossPopWord.textContent = cleanWord(definition.word);
      glossPopBody.textContent = definition.body;
      glossPopScore.textContent = String(definition.score || 0) + " points";
      glossPopAuthor.textContent = definition.penName || "a reader";
      if (glossDebateLink) glossDebateLink.href = "/gloss-debate?id=" + encodeURIComponent(definition.id);
      for (const button of glossPop.querySelectorAll("[data-gloss-vote]")) {
        button.classList.toggle("on", Number(button.dataset.glossVote) === Number(definition.myVote || 0));
      }
      const rect = anchor.getBoundingClientRect();
      glossPop.hidden = false;
      const width = 270;
      glossPop.style.left = Math.min(Math.max(rect.left + rect.width / 2 - width / 2, 8), window.innerWidth - width - 8) + "px";
      glossPop.style.top = Math.min(rect.bottom + 8, window.innerHeight - 180) + "px";
    };

    const renderDefinitions = (definitions) => {
      allDefinitions = definitions;
      definitionList.replaceChildren();
      const shown = definitions.filter((definition) => definition.language === glossLanguage);
      if (!shown.length) {
        const empty = document.createElement("p");
        empty.className = "thread-empty";
        empty.textContent = "No " + languageName(glossLanguage) + " glosses for this text yet.";
        definitionList.append(empty);
      } else {
        for (const definition of shown.sort((a, b) => (b.score || 0) - (a.score || 0))) definitionList.append(definitionCard(definition));
      }
      definitionCount.textContent = String(shown.length);
      renderGlosses();
      renderGlowBoard(definitions);
    };

    const loadDefinitions = async () => {
      if (!definitionForm) return;
      const query = "/definitions?book=" + encodeURIComponent(definitionForm.dataset.book) + "&chapter=" + encodeURIComponent(definitionForm.dataset.chapter);
      const endpoint = previewOnly ? query : `${API}/api/definitions?book=${encodeURIComponent(definitionForm.dataset.book)}&chapter=${encodeURIComponent(definitionForm.dataset.chapter)}`;
      try {
        const response = await fetch(endpoint, { credentials: "same-origin" });
        if (!response.ok) return;
        const data = await response.json();
        renderDefinitions(data.definitions || []);
      } catch {}
    };

    const eslToggle = document.querySelector("[data-esl-toggle]");
    const paintEslToggle = () => {
      if (!eslToggle) return;
      eslToggle.textContent = eslLayer ? "ESL on" : "ESL off";
      eslToggle.setAttribute("aria-pressed", String(eslLayer));
      eslToggle.setAttribute("aria-label", eslLayer ? "Hide ESL support" : "Show ESL support");
      eslToggle.classList.toggle("on", eslLayer);
    };
    const setEslLayer = (on, { reload = true } = {}) => {
      eslLayer = Boolean(on);
      paintEslToggle();
      if (eslLayer) {
        renderGlosses();
        if (reload) loadDefinitions();
      } else {
        renderGlosses();
        if (glossPop) glossPop.hidden = true;
      }
    };
    eslToggle?.addEventListener("click", () => setEslLayer(!eslLayer));
    paintEslToggle();

    const loadGlow = async () => {
      if (!definitionForm) return;
      const endpoint = previewOnly
        ? `/gloss-glow?book=${encodeURIComponent(definitionForm.dataset.book)}&chapter=${encodeURIComponent(definitionForm.dataset.chapter)}`
        : `${API}/api/gloss-glow?book=${encodeURIComponent(definitionForm.dataset.book)}&chapter=${encodeURIComponent(definitionForm.dataset.chapter)}`;
      try {
        const response = await fetch(endpoint, { credentials: "same-origin" });
        if (!response.ok) return;
        const data = await response.json();
        if (Array.isArray(data.glows)) renderGlowBoard(data.glows);
      } catch {}
    };

    for (const button of glowWindowButtons) {
      button.addEventListener("click", () => {
        glowWindow = button.dataset.glowWindow === "week" ? "week" : "all";
        glowWindowButtons.forEach((candidate) => candidate.classList.toggle("on", candidate === button));
        renderGlowBoard(allDefinitions);
      });
    }

    for (const button of glossLanguageButtons) {
      button.addEventListener("click", () => {
        glossLanguage = button.dataset.glossLanguage;
        glossLanguageButtons.forEach((candidate) => candidate.classList.toggle("on", candidate === button));
        if (glossPop) glossPop.hidden = true;
        renderDefinitions(allDefinitions);
      });
    }

    if (glossPop) {
      glossPop.addEventListener("click", (event) => {
        const button = event.target.closest("[data-gloss-vote]");
        if (button && activeGloss) voteGloss(activeGloss, Number(button.dataset.glossVote));
      });
      document.addEventListener("click", (event) => {
        if (!glossPop.hidden && !glossPop.contains(event.target) && !event.target.closest(".interlinear-gloss")) glossPop.hidden = true;
      });
      window.addEventListener("scroll", () => { if (glossPop) glossPop.hidden = true; }, true);
    }
    const structureLabels = {
      exposition: "Exposition",
      inciting: "Inciting incident",
      rising: "Rising action",
      climax: "Climax",
      falling: "Falling action",
      resolution: "Resolution / denouement",
    };

    const renderStructure = (marks) => {
      if (!structureList) return;
      structureList.replaceChildren();
      for (const mark of marks) {
        const item = document.createElement("div");
        item.className = "structure-item";
        const kind = document.createElement("span");
        kind.className = "structure-item-kind";
        kind.textContent = structureLabels[mark.kind] || mark.kind;
        const quote = document.createElement("p");
        quote.className = "structure-item-quote";
        quote.textContent = "“" + (mark.quote || "") + "”";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "remove";
        remove.addEventListener("click", async () => {
          const response = await fetch("/structure?id=" + encodeURIComponent(mark.id), { method: "DELETE", credentials: "same-origin" });
          if (response.ok) loadStructure();
        });
        item.append(kind, quote, remove);
        structureList.append(item);
      }
      if (!marks.length) {
        const empty = document.createElement("p");
        empty.className = "structure-empty";
        empty.textContent = "No structure marks yet.";
        structureList.append(empty);
      }
      if (structureCount) structureCount.textContent = String(marks.length);
      for (const word of document.querySelectorAll(".reading-body .word.structure-mark")) {
        word.classList.remove("structure-mark", "structure-climax", "structure-rising", "structure-falling", "structure-resolution");
      }
      for (const mark of marks) {
        const word = document.querySelector(`.reading-body .word[data-i="${Number(mark.from_word)}"]`);
        if (!word) continue;
        word.classList.add("structure-mark", "structure-" + mark.kind);
        word.title = structureLabels[mark.kind] || mark.kind;
      }
    };

    const loadStructure = async () => {
      if (!structurePanel || !structureList) return;
      const reading = document.querySelector(".reading-body");
      try {
        const response = await fetch("/structure?book=" + encodeURIComponent(reading?.dataset.book || "") + "&chapter=" + encodeURIComponent(reading?.dataset.chapter || ""), { credentials: "same-origin" });
        if (!response.ok) return;
        const data = await response.json();
        renderStructure(data.marks || []);
      } catch {}
    };

    for (const button of structureButtons) {
      button.addEventListener("click", () => {
        structureKind = button.dataset.structureKind;
        structureButtons.forEach((candidate) => candidate.classList.toggle("on", candidate === button));
        if (structureStatus) structureStatus.textContent = (structureLabels[structureKind] || structureKind) + " selected — click a word.";
      });
    }

    if (structurePanel) {
      fetch("/me", { credentials: "same-origin" })
        .then((response) => response.ok ? response.json() : null)
        .then((data) => {
          if (!data || data.role !== "teacher") {
            structureTab?.remove();
            structurePanel.remove();
          }
        })
        .catch(() => {});
    }

    const setMode = (mode, { sync = false } = {}) => {
      for (const button of modes) {
        const on = button.dataset.mode === mode;
        button.classList.toggle("on", on);
        button.setAttribute("aria-selected", String(on));
      }
      for (const panel of panels) {
        panel.hidden = panel.dataset.panel !== mode;
      }
      if (marginStatus) marginStatus.textContent = mode === "esl" ? "ESL support shown." : mode === "structure" ? "Story shape shown." : "Literary commentary shown.";
      if (mode === "esl") {
        eslLayer = true;
        paintEslToggle();
      }
      if (!eslLayer) {
        for (const node of document.querySelectorAll(".interlinear-gloss")) node.remove();
        for (const node of document.querySelectorAll(".reading-body .word.has-gloss")) node.classList.remove("has-gloss");
        document.querySelector(".reading-body")?.classList.remove("with-glosses");
        if (glossPop) glossPop.hidden = true;
      }
      if (mode === "esl") loadDefinitions();
      if (mode === "structure") loadStructure();
      if (sync) setQuery("margin", mode === "esl" ? "esl" : mode === "structure" ? "structure" : null);
    };
    for (const button of modes) button.addEventListener("click", () => setMode(button.dataset.mode, { sync: true }));

    definitionForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const word = cleanWord(definitionForm.querySelector('[name="word"]').value);
      const body = definitionForm.querySelector('[name="body"]').value.trim();
      const language = definitionForm.querySelector('[name="language"]')?.value || "en";
      if (!word || !body) return;
      if (/\s/.test(word)) { definitionStatus.textContent = "Choose one word, not a phrase."; return; }
      const button = definitionForm.querySelector("button");
      button.disabled = true;
      definitionStatus.textContent = "saving…";
      try {
        if (previewOnly) {
          const form = new URLSearchParams({
            book: definitionForm.dataset.book,
            chapter: definitionForm.dataset.chapter,
            unit: definitionForm.dataset.unit,
            word,
            language,
            cefr: "C1",
            body,
            example: "",
            quote: word,
          });
          const response = await fetch("/definitions", { method: "POST", body: form, credentials: "same-origin" });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            if (response.status === 401) throw new Error("Your session has ended. Sign in again to save a gloss.");
            throw new Error(data.error || `Gloss save failed (${response.status}).`);
          }
          definitionStatus.textContent = languageName(language) + " · saved";
          definitionForm.reset();
          await loadDefinitions();
        } else {
          const response = await fetch(`${API}/api/definitions`, {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ book: definitionForm.dataset.book, chapter: Number(definitionForm.dataset.chapter), word, body }),
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "definition failed");
          definitionStatus.textContent = "saved to local copy";
          definitionForm.reset();
          await loadDefinitions();
        }
      } catch (error) {
        definitionStatus.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });

    // Word-anchored gloss capture: right-click a word to gloss it where it sits.
    if (definitionForm) {
      const readingBody = document.querySelector(".reading-body");
      const menu = document.createElement("div");
      menu.className = "word-context-menu";
      menu.hidden = true;
      menu.innerHTML = '<button type="button" data-gloss-action>Gloss this word</button>';
      document.body.appendChild(menu);
      let menuWord = null;

      const capture = document.createElement("form");
      capture.className = "gloss-capture";
      capture.hidden = true;
      capture.innerHTML = [
        '<div class="gloss-capture-head"><span class="eyebrow">gloss</span><strong data-gloss-capture-word></strong><button type="button" class="gloss-capture-close" aria-label="Close gloss">×</button></div>',
        '<label>Language<select name="language"><option value="en">English</option><option value="zh">中文</option></select></label>',
        '<label>Gloss in your own words<textarea name="body" rows="3" maxlength="240" placeholder="What does it mean here?" required></textarea></label>',
        '<div class="gloss-capture-actions"><button type="submit">Add gloss</button><button type="button" data-gloss-cancel>Cancel</button><span data-gloss-status></span></div>'
      ].join("");
      document.body.appendChild(capture);
      const captureWord = capture.querySelector("[data-gloss-capture-word]");
      const captureStatus = capture.querySelector("[data-gloss-status]");
      let captureWordText = "";
      let captureQuoteText = "";

      const closeMenu = () => { menu.hidden = true; menuWord = null; };
      const closeCapture = () => { capture.hidden = true; captureStatus.textContent = ""; };
      const openCapture = (word) => {
        if (!word) return;
        const clone = word.cloneNode(true);
        clone.querySelectorAll(".interlinear-gloss, .glossed").forEach((node) => node.remove());
        captureQuoteText = (clone.textContent || "").replace(/\s+/g, " ").trim().slice(0, 240);
        captureWordText = cleanWord(captureQuoteText);
        if (!captureWordText || /\s/.test(captureWordText)) {
          captureStatus.textContent = "Choose one word without punctuation.";
          return;
        }
        eslLayer = true;
        paintEslToggle();
        captureWord.textContent = "“" + captureWordText + "”";
        capture.querySelector("textarea").value = "";
        capture.querySelector("select").value = glossLanguage;
        capture.hidden = false;
        const rect = word.getBoundingClientRect();
        capture.style.left = Math.max(10, Math.min(rect.left, window.innerWidth - 350)) + "px";
        capture.style.top = (rect.bottom + 260 > window.innerHeight ? Math.max(10, rect.top - 260) : rect.bottom + 10) + "px";
        capture.querySelector("textarea").focus();
      };
      const openMenu = (word, x, y) => {
        menuWord = word;
        menu.hidden = false;
        menu.style.left = Math.max(8, Math.min(x, window.innerWidth - 190)) + "px";
        menu.style.top = Math.max(8, Math.min(y, window.innerHeight - 52)) + "px";
        menu.querySelector("[data-gloss-action]").focus();
      };

      readingBody?.addEventListener("contextmenu", (event) => {
        const word = event.target.closest(".word");
        if (!word || event.target.closest(".interlinear-gloss")) return;
        event.preventDefault();
        openMenu(word, event.clientX, event.clientY);
      });
      menu.querySelector("[data-gloss-action]").addEventListener("click", () => {
        const word = menuWord;
        closeMenu();
        openCapture(word);
      });
      capture.querySelector(".gloss-capture-close").addEventListener("click", closeCapture);
      capture.querySelector("[data-gloss-cancel]").addEventListener("click", closeCapture);
      document.addEventListener("click", (event) => {
        if (!menu.hidden && !menu.contains(event.target)) closeMenu();
      });
      window.addEventListener("scroll", () => { if (!menu.hidden) closeMenu(); }, true);
      document.addEventListener("keydown", (event) => { if (event.key === "Escape") { closeMenu(); closeCapture(); } });

      capture.addEventListener("submit", async (event) => {
        event.preventDefault();
        const body = capture.querySelector("textarea").value.trim();
        const language = capture.querySelector("select").value;
        if (!captureWordText || !body) return;
        const button = capture.querySelector('button[type="submit"]');
        button.disabled = true;
        captureStatus.textContent = "saving…";
        try {
          const payload = new URLSearchParams({
            book: definitionForm.dataset.book || "",
            chapter: definitionForm.dataset.chapter || "",
            unit: definitionForm.dataset.unit || "",
            word: captureWordText.toLowerCase(),
            language,
            cefr: "C1",
            body,
            example: "",
            quote: captureQuoteText || captureWordText,
          });
          const response = await fetch(previewOnly ? "/definitions" : `${API}/api/definitions`, {
            method: "POST",
            body: payload,
            credentials: "same-origin",
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            if (response.status === 401) throw new Error("Your session has ended. Sign in again to save a gloss.");
            throw new Error(data.error || "Could not save that gloss.");
          }
          captureStatus.textContent = "saved";
          capture.querySelector("textarea").value = "";
          await loadDefinitions();
          setEslLayer(true, { reload: false });
          closeCapture();
        } catch (error) {
          captureStatus.textContent = error.message;
        } finally {
          button.disabled = false;
        }
      });
    }

    const initialMarginParam = new URL(location.href).searchParams.get("margin");
    const initialMargin = initialMarginParam === "esl" ? "esl" : initialMarginParam === "structure" ? "structure" : "commentary";
    setMode(initialMargin);
    if (initialMargin !== "esl") loadDefinitions();
    loadGlow();
    setInterval(() => {
      const panel = document.querySelector('[data-panel="esl"]');
      if (document.visibilityState === "visible" && panel && !panel.hidden) loadGlow();
    }, 20000);

    const drawer = document.getElementById("thread-drawer");
    const scrim = document.querySelector(".thread-scrim");
    const threadLive = document.getElementById("thread-live");
    const pageRegions = [...document.body.children].filter((element) => element !== drawer && element !== scrim && element.tagName !== "SCRIPT");
    const drawerFocusable = () => [...drawer.querySelectorAll('a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((element) => element.offsetParent !== null);
    const setBackgroundInert = (inert) => {
      for (const region of pageRegions) {
        if (inert) region.setAttribute("inert", "");
        else region.removeAttribute("inert");
      }
    };
    const quoteBox = document.getElementById("thread-quote");
    const rootBox = document.getElementById("thread-root");
    const repliesBox = document.getElementById("thread-replies-list");
    const replyCount = document.getElementById("thread-reply-count");
    const replyForm = document.getElementById("thread-reply-form");
    const threadStatus = replyForm?.querySelector("[data-thread-status]");
    const liftButton = document.getElementById("thread-lift");
    let activeRoot = null;
    let activeLifted = false;
    let restoreFocus = null;

    if (!previewOnly) fetch(`${API}/api/session`, { credentials: "include" })
      .then((response) => response.json())
      .then((data) => {
        if (liftButton && data.account?.role === "teacher") liftButton.hidden = false;
      })
      .catch(() => {});

    const paintLift = () => {
      if (!liftButton) return;
      liftButton.textContent = activeLifted ? "Lifted ✓" : "Lift note";
      liftButton.setAttribute("aria-pressed", String(activeLifted));
    };

    const loadLift = async (id) => {
      if (previewOnly) return;
      const book = replyForm?.dataset.book;
      const chapter = replyForm?.dataset.chapter;
      if (!book || !chapter) return;
      try {
        const response = await fetch(`${API}/api/lifts?book=${encodeURIComponent(book)}&chapter=${chapter}`, { credentials: "include" });
        const data = await response.json();
        activeLifted = Boolean(response.ok && (data.lifts || []).includes(id));
      } catch {
        activeLifted = false;
      }
      paintLift();
    };

    const markLiftedCard = (id, lifted) => {
      document.querySelectorAll(`[data-thread="${id}"]`).forEach((card) => card.classList.toggle("lifted", lifted));
    };

    liftButton?.addEventListener("click", async () => {
      if (!activeRoot?.id) return;
      const book = replyForm?.dataset.book;
      const chapter = replyForm?.dataset.chapter;
      liftButton.disabled = true;
      try {
        const response = await fetch(activeLifted ? `${API}/api/lifts/${encodeURIComponent(activeRoot.id)}` : `${API}/api/lifts`, {
          method: activeLifted ? "DELETE" : "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: activeLifted ? undefined : JSON.stringify({ note_id: activeRoot.id, book, chapter }),
        });
        if (!response.ok) throw new Error("lift failed");
        activeLifted = !activeLifted;
        markLiftedCard(activeRoot.id, activeLifted);
        paintLift();
      } catch {
        if (threadLive) threadLive.textContent = "The local lift failed.";
      } finally {
        liftButton.disabled = false;
      }
    });

    const loadPageLifts = async () => {
      if (previewOnly) return;
      const book = replyForm?.dataset.book;
      const chapter = replyForm?.dataset.chapter;
      if (!book || !chapter) return;
      try {
        const response = await fetch(`${API}/api/lifts?book=${encodeURIComponent(book)}&chapter=${chapter}`, { credentials: "include" });
        const data = await response.json();
        for (const id of data.lifts || []) markLiftedCard(id, true);
      } catch {}
    };

    const metaLine = (note) => `${note.role === "teacher" ? "teacher" : note.penName || "a reader"} · ${note.tag || "note"}`;

    const weekBadge = (note) => {
      if (!note || note.role === "teacher") return null;
      const score = Number(note.weeklyScore);
      if (!Number.isFinite(score)) return null;
      const badge = document.createElement("span");
      badge.className = "reader-week";
      badge.title = "Weekly reading average, Monday to Sunday";
      badge.setAttribute("aria-label", `Weekly reading score ${score.toFixed(1)} out of 10`);
      badge.textContent = score.toFixed(1);
      return badge;
    };

    const attachWeekBadge = (node, note) => {
      const badge = weekBadge(note);
      if (badge) node.append(badge);
    };

    const noteNode = (note) => {
      const article = document.createElement("article");
      article.className = `thread-note${note.role === "teacher" ? " teacher" : ""}`;
      const body = document.createElement("p");
      body.className = "thread-note-body";
      body.innerHTML = mentionHtml(note.body);
      const meta = document.createElement("p");
      meta.className = "thread-note-meta";
      meta.textContent = metaLine(note);
      attachWeekBadge(meta, note);
      article.append(body, meta);
      return article;
    };

    const showThread = (data, fallback) => {
      activeRoot = fallback;
      const root = data?.root || fallback;
      if (!root) return;
      activeRoot = root;
      quoteBox.textContent = data?.anchor?.quote || fallback.quote || "The quotation around this note.";
      rootBox.replaceChildren(noteNode(root));
      const replies = data?.replies || [];
      repliesBox.replaceChildren();
      if (!replies.length) {
        const empty = document.createElement("p");
        empty.className = "thread-empty";
        empty.textContent = "No replies yet. This is the first space inside the quotation.";
        repliesBox.append(empty);
      } else {
        for (const reply of replies) repliesBox.append(noteNode(reply));
      }
      replyCount.textContent = String(replies.length);
    };

    const fallbackFor = (id) => {
      const card = [...document.querySelectorAll("[data-thread]")].find((candidate) => candidate.dataset.thread === id);
      if (!card) return { id, quote: "", body: "", penName: "a reader", role: "pupil", tag: "note" };
      return {
        id, quote: card.dataset.quote || "", body: card.dataset.body || "",
        penName: card.dataset.author || "a reader", role: card.dataset.role || "pupil", tag: card.dataset.tag || "note",
      };
    };

    const openThread = async (id, fallback, { pushHistory = true, focus = true } = {}) => {
      if (!id) return;
      if (pushHistory) setQuery("thread", id, "push");
      restoreFocus = document.activeElement;
      drawer.classList.add("open");
      drawer.setAttribute("aria-hidden", "false");
      scrim.hidden = false;
      requestAnimationFrame(() => scrim.classList.add("open"));
      document.body.classList.add("thread-open");
      setBackgroundInert(true);
      if (threadLive) threadLive.textContent = "Thread opened. Quotation and replies are inside this dialog.";
      quoteBox.textContent = fallback.quote || "The quotation around this note.";
      rootBox.replaceChildren(noteNode(fallback));
      repliesBox.replaceChildren();
      replyCount.textContent = "0";
      threadStatus.textContent = "";
      replyForm.reset();
      if (!previewOnly) {
        try {
          const response = await fetch(`${API}/api/thread?id=${encodeURIComponent(id)}`, { credentials: "include" });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "thread unavailable");
          showThread(data, fallback);
        } catch {
          // The snapshot is still enough to open the space when the local API is offline.
          showThread(null, fallback);
        }
      } else {
        const note = (window.__liveFieldNotes || []).find((item) => item.id === id);
        showThread(note ? { root: note, replies: note.replies || [], anchor: { quote: note.quote || "" } } : null, fallback);
      }
      await loadLift(id);
      if (focus) drawer.querySelector(".thread-close")?.focus();
    };

    const closeThread = ({ fromHistory = false } = {}) => {
      drawer.classList.remove("open");
      drawer.setAttribute("aria-hidden", "true");
      scrim.classList.remove("open");
      document.body.classList.remove("thread-open");
      setBackgroundInert(false);
      if (threadLive) threadLive.textContent = "Thread closed.";
      window.setTimeout(() => { if (!drawer.classList.contains("open")) scrim.hidden = true; }, 240);
      if (!fromHistory) setQuery("thread", null);
      restoreFocus?.focus?.();
    };

    document.addEventListener("click", (event) => {
      const card = event.target.closest("[data-thread]");
      if (card) {
        openThread(card.dataset.thread, fallbackFor(card.dataset.thread));
        return;
      }
      if (event.target.closest("[data-thread-close]")) closeThread();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Tab" && drawer.classList.contains("open")) {
        const focusable = drawerFocusable();
        if (!focusable.length) {
          event.preventDefault();
          drawer.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || !drawer.contains(active))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (active === last || !drawer.contains(active))) {
          event.preventDefault();
          first.focus();
        }
        return;
      }
      if (event.key === "Escape" && drawer.classList.contains("open")) {
        closeThread();
        return;
      }
      const card = event.target.closest?.("[data-thread]");
      if (card && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        card.click();
      }
    });

    window.addEventListener("popstate", () => {
      const params = new URLSearchParams(location.search);
      setMode(params.get("margin") === "esl" ? "esl" : params.get("margin") === "structure" ? "structure" : "commentary");
      const id = params.get("thread");
      if (id) {
        if (!drawer.classList.contains("open") || activeRoot?.id !== id) {
          openThread(id, fallbackFor(id), { pushHistory: false, focus: false });
        }
      } else if (drawer.classList.contains("open")) {
        closeThread({ fromHistory: true });
      }
    });

    const initialThread = new URL(location.href).searchParams.get("thread");
    if (initialThread) openThread(initialThread, fallbackFor(initialThread), { pushHistory: false });
    loadPageLifts();

    replyForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const textarea = replyForm.querySelector("textarea");
      const body = textarea.value.trim();
      if (!body || !activeRoot?.id) return;
      const button = replyForm.querySelector("button");
      button.disabled = true;
      threadStatus.textContent = "posting…";
      try {
        if (previewOnly) {
          const form = new URLSearchParams({ parent: activeRoot.id, body });
          const response = await fetch("/reply", { method: "POST", body: form, credentials: "same-origin" });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.error || "reply failed");
          repliesBox.querySelector(".thread-empty")?.remove();
          repliesBox.append(noteNode({ body, penName: "you", role: "pupil", tag: "reply" }));
          replyCount.textContent = String(Number(replyCount.textContent) + 1);
          textarea.value = "";
          threadStatus.textContent = "reply saved inside the anchor";
          return;
        }
        const response = await fetch(`${API}/api/notes`, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ book: replyForm.dataset.book, chapter: Number(replyForm.dataset.chapter), parent_id: activeRoot.id, body }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "reply failed");
        repliesBox.querySelector(".thread-empty")?.remove();
        repliesBox.append(noteNode(data.note));
        replyCount.textContent = String(Number(replyCount.textContent) + 1);
        textarea.value = "";
        threadStatus.textContent = "reply saved inside the anchor";
      } catch (error) {
        threadStatus.textContent = /read this text/i.test(error.message)
          ? "Read for a few seconds first — Jollimo records reading time every 5 seconds, then post again."
          : error.message;
      } finally {
        button.disabled = false;
      }
    });
  