
    const escapeText = (value) => String(value).replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));
    const mentionHtml = (value) => escapeText(value).replace(
      /(^|[\s([{])@([A-Z][A-Za-z0-9'’\-]*(?:\s+[A-Z][A-Za-z0-9'’\-]*){0,2})/g,
      (whole, before, name) => before + '<span class="reader-mention">@' + name + "</span>",
    );
    window.__jollimoMentionHtml = mentionHtml;
    const pasteFields = (form) => (window.__jollimoPasteOrigin && typeof window.__jollimoPasteOrigin.read === "function" ? window.__jollimoPasteOrigin.read(form) : {});

    // One boot request per reader page; the field, own notes, ESL data, links,
    // assignments, score and signed-in role all travel with it.
    const bootBody = document.querySelector(".reading-body");
    if (bootBody && !window.__jollimoReaderData) {
      const bootParams = new URLSearchParams({
        book: bootBody.dataset.book || "",
        chapter: bootBody.dataset.chapter || "",
        unit: bootBody.dataset.unit || "",
        extras: "1",
        offset: String(new Date().getTimezoneOffset()),
      });
      window.__jollimoReaderData = fetch("/field?" + bootParams.toString(), { credentials: "same-origin" })
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
    }

    // One /me request per page; the reader scripts share it.
    window.__jollimoMe = window.__jollimoMe || (() => {
      if (!window.__jollimoMePromise) {
        const fromBoot = window.__jollimoReaderData
          ? window.__jollimoReaderData.then((data) => (data && data.me) || null)
          : Promise.resolve(null);
        window.__jollimoMePromise = fromBoot.then((me) => me || fetch("/me", { credentials: "same-origin" })
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null));
      }
      return window.__jollimoMePromise;
    });

    // Signed-in readers get a print edition of any unit. The server route is the gate.
    (() => {
      if (!/^\/book\/[a-z0-9-]+\/\d+\/?$/.test(location.pathname)) return;
      if (document.querySelector(".reader-print")) return;
      window.__jollimoMe().then((data) => {
        if (!data || data.ok !== true) return;
        const match = location.pathname.match(/^\/book\/([a-z0-9-]+)\/(\d+)\/?$/);
        const nav = document.querySelector(".masthead nav");
        if (!match || !nav || document.querySelector(".reader-print")) return;
        const link = document.createElement("a");
        link.className = "reader-print";
        link.href = "/print-edition?book=" + encodeURIComponent(match[1]) + "&unit=" + encodeURIComponent(match[2]);
        link.textContent = "Print / PDF";
        link.title = "Print this text as a formatted PDF";
        link.style.cssText = "color:var(--muted);font-size:11px;font-weight:650;letter-spacing:.08em;text-transform:uppercase;text-decoration:none;white-space:nowrap";
        nav.insertBefore(link, nav.querySelector("[data-theme-toggle]"));
      });
    })();

    // Saves are immediate; the model review runs after the reload and publishes when it passes.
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
      try {
        localStorage.setItem("jollimo.noteSource", "mine");
      } catch {}
    };
    const dropPendingReview = (id) => writePendingReviews(readPendingReviews().filter((item) => item.id !== id));
    let reviewProcessing = false;
    async function processPendingReviews() {
      if (reviewProcessing) return;
      const items = readPendingReviews();
      if (!items.length) return;
      reviewProcessing = true;
      let reload = false;
      let source = "";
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
            if (response.status < 500) dropPendingReview(item.id);
            continue;
          }
          let data = {};
          try { data = await response.json(); } catch {}
          dropPendingReview(item.id);
          if (item.path === location.pathname) {
            reload = true;
            source = data.published ? "club" : "mine";
          }
        }
      } finally {
        reviewProcessing = false;
      }
      if (source) {
        try { localStorage.setItem("jollimo.noteSource", source); } catch {}
      }
      if (reload) window.setTimeout(() => location.reload(), 120);
    }
    window.setTimeout(processPendingReviews, 0);

    // Source texts use Markdown underscores for emphasis. The reader renders plain
    // text, so strip those markers without changing token order or word indices.
    const stripEmphasisMarks = (value) => String(value ?? "").replace(/_/g, "");
    {
      const body = document.querySelector(".reading-body");
      if (body) {
        const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          // Windowed and lazy units must keep their raw underscores until the
          // tokenizer has numbered every whitespace token. Stripping first made
          // underscore-only tokens vanish and shifted all later word indices.
          if (node.parentElement?.closest?.('[data-lazy-words], [data-word-mode="window"]')) continue;
          if (node.nodeValue && node.nodeValue.includes("_")) node.nodeValue = stripEmphasisMarks(node.nodeValue);
        }
      }
    }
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
              span.textContent = stripEmphasisMarks(token);
              fragment.append(span);
            }
          }
          node.parentNode.replaceChild(fragment, node);
        }
      }
    }

    // ---------------------------------------------------------------------------------------------
    // WORD REGISTRY
    // Every word in a unit carries one index (data-i), fixed when the page is built. A short unit ships with all
    // its words spanned. A long unit ships as plain text, and the browser spans its words only where the reader is
    // looking: lines and paragraphs near the viewport are spanned, and those far away go back to plain text.
    // Notes, glosses, marks and selections address a word by index, so none of them depends on which spans exist.
    const WordRegistry = (() => {
      const body = document.querySelector(".reading-body[data-word-mode]");
      if (!body) return null;
      const windowed = body.dataset.wordMode === "window";
      const byElement = new Map();
      const units = [];
      const lookup = [];
      let total = 0;
      for (const element of body.querySelectorAll("[data-w-start]")) {
        const unit = { el: element, start: Number(element.dataset.wStart) || 0, count: Number(element.dataset.wCount) || 0, text: stripEmphasisMarks(element.textContent), tokenText: String(element.textContent), spans: null, hydrated: !windowed, bounds: null };
        units.push(unit);
        byElement.set(element, unit);
        total = Math.max(total, unit.start + unit.count);
        if (!unit.count) continue;
        lookup.push(unit);
        if (!windowed) {
          unit.spans = new Array(unit.count);
          for (const span of element.querySelectorAll(".word")) unit.spans[Number(span.dataset.i) - unit.start] = span;
        }
      }

      // The raw token stream stays on the unit for numbering; only the visible
      // text drops underscore markers while a paragraph is still unhydrated.
      if (windowed) for (const unit of lookup) if (!unit.hydrated) unit.el.textContent = unit.text;

      // What has been said about a word: classes, a title, and a child element (a gloss). It is kept by word index,
      // so it is put back on the word whenever its line or paragraph is spanned again.
      const decorated = new Map();
      const listeners = [];
      const live = new Set();
      let baseClass = "";
      let notice = 0;
      const state = (index) => {
        let record = decorated.get(index);
        if (!record) decorated.set(index, (record = { classes: new Set(), title: "", attach: null }));
        return record;
      };
      if (windowed) {
        // A word the page itself marked is part of the page's state, and survives being spanned again.
        for (const unit of lookup) {
          for (const span of unit.el.querySelectorAll(".word")) {
            const record = state(Number(span.dataset.i));
            for (const name of span.classList) if (name !== "word") record.classes.add(name);
          }
        }
      }
      const changed = () => {
        if (notice) return;
        notice = window.setTimeout(() => { notice = 0; for (const listener of listeners) listener(); }, 0);
      };
      const paint = (unit) => {
        const last = unit.start + unit.count;
        for (const [index, record] of decorated) {
          if (index < unit.start || index >= last) continue;
          const span = unit.spans[index - unit.start];
          if (!span) continue;
          for (const name of record.classes) span.classList.add(name);
          if (record.title) span.title = record.title;
          if (record.attach) record.attach(span);
        }
      };
      // Text wraps a hair differently when every word is its own span than when it is one run of text, and in a few
      // paragraphs that is one line. When that happens above the viewport, everything the reader is looking at would
      // jump by a line. So after a batch of changes the scroll is moved by exactly what the paragraphs above the
      // viewport grew or shrank, measured from each one's own height before and after.
      let above = [];
      let holdPending = false;
      const holdView = () => {
        holdPending = false;
        const changed = above;
        above = [];
        let moved = 0;
        for (const item of changed) moved += item.el.getBoundingClientRect().height - item.height;
        if (moved) window.scrollBy({ top: moved, left: 0, behavior: "instant" });
      };
      const noteChange = (unit, rect) => {
        if (rect.bottom <= 0 && !above.some((item) => item.el === unit.el)) above.push({ el: unit.el, height: rect.height });
        if (!holdPending) { holdPending = true; Promise.resolve().then(holdView); }
      };
      // `rect` is the paragraph's position just before it is changed, when the caller has it already (the observer
      // does); otherwise it is read here.
      const hydrate = (unit, rect) => {
        if (unit.hydrated) return;
        const fragment = document.createDocumentFragment();
        const spans = new Array(unit.count);
        let index = unit.start;
        for (const part of unit.tokenText.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { fragment.append(document.createTextNode(part)); continue; }
          const span = document.createElement("span");
          span.className = baseClass ? "word " + baseClass : "word";
          span.dataset.i = String(index);
          span.textContent = stripEmphasisMarks(part);
          spans[index - unit.start] = span;
          index += 1;
          fragment.append(span);
        }
        noteChange(unit, rect || unit.el.getBoundingClientRect());
        unit.el.replaceChildren(fragment);
        unit.spans = spans;
        unit.hydrated = true;
        live.add(unit);
        paint(unit);
        changed();
      };
      const dehydrate = (unit, rect) => {
        if (!unit.hydrated || !windowed) return;
        noteChange(unit, rect || unit.el.getBoundingClientRect());
        unit.el.replaceChildren(document.createTextNode(unit.text));
        unit.spans = null;
        unit.hydrated = false;
        live.delete(unit);
        changed();
      };

      // Where each word starts and ends inside its unit's text. Words are the runs between whitespace, exactly as
      // the page was numbered.
      const bounds = (unit) => {
        if (unit.bounds) return unit.bounds;
        const starts = [];
        const ends = [];
        let inside = false;
        for (let at = 0; at < unit.text.length; at += 1) {
          const space = /\s/.test(unit.text.charAt(at));
          if (!space && !inside) { starts.push(at); inside = true; }
          else if (space && inside) { ends.push(at); inside = false; }
        }
        if (inside) ends.push(unit.text.length);
        unit.bounds = { starts, ends };
        return unit.bounds;
      };
      const firstEndingAfter = (unit, at) => {
        const { ends } = bounds(unit);
        let low = 0; let high = ends.length - 1; let found = -1;
        while (low <= high) {
          const middle = (low + high) >> 1;
          if (ends[middle] > at) { found = middle; high = middle - 1; } else low = middle + 1;
        }
        return found;
      };
      const lastStartingBefore = (unit, at, atItsStart = false) => {
        const { starts } = bounds(unit);
        let low = 0; let high = starts.length - 1; let found = -1;
        while (low <= high) {
          const middle = (low + high) >> 1;
          if (starts[middle] < at || (atItsStart && starts[middle] === at)) { found = middle; low = middle + 1; } else high = middle - 1;
        }
        return found;
      };
      const unitAt = (index) => {
        let low = 0; let high = lookup.length - 1;
        while (low <= high) {
          const middle = (low + high) >> 1;
          const unit = lookup[middle];
          if (index < unit.start) high = middle - 1;
          else if (index >= unit.start + unit.count) low = middle + 1;
          else return unit;
        }
        return null;
      };
      const neighbour = (unit, step) => lookup[lookup.indexOf(unit) + step] || null;

      // A word's text, taken from the unit's own text, so it reads the same whether or not it is spanned.
      const tokenList = (unit) => unit.tokenText.split(/\s+/).filter(Boolean);
      const tokenText = (index) => {
        const unit = unitAt(index);
        if (!unit) return "";
        return stripEmphasisMarks(tokenList(unit)[index - unit.start] || "");
      };
      // The first word in the unit at which `test` holds, or -1.
      const firstIndexWhere = (test) => {
        for (const unit of lookup) {
          const tokens = tokenList(unit);
          for (let k = 0; k < tokens.length; k += 1) if (test(tokens[k])) return unit.start + k;
        }
        return -1;
      };
      // For each key, the first word whose key matches. One pass over the text.
      const firstIndexByKeys = (keys, keyOf) => {
        const wanted = new Set(keys);
        const found = new Map();
        for (const unit of lookup) {
          const tokens = tokenList(unit);
          for (let k = 0; k < tokens.length; k += 1) {
            const key = keyOf(tokens[k]);
            if (!wanted.has(key) || found.has(key)) continue;
            found.set(key, unit.start + k);
            if (found.size === wanted.size) return found;
          }
        }
        return found;
      };

      // The character position of a range boundary inside a unit's text. Text that decoration added (a gloss set
      // under a word) is not part of the unit's text and is skipped, so positions hold when a gloss appears.
      const isOwnText = (node, unit) => {
        const parent = node.parentElement;
        return parent === unit.el || (Boolean(parent) && parent.classList.contains("word") && parent.firstChild === node);
      };
      // A boundary can be given on the paragraph itself rather than in its text (a whole paragraph selected, a
      // selection that runs on into what follows it): before the paragraph is position 0, at or past its end the
      // whole text.
      const charInUnit = (unit, node, offset) => {
        const point = document.createRange();
        try { point.setStart(node, offset); } catch { return unit.text.length; }
        point.collapse(true);
        if (point.comparePoint(unit.el, 0) > 0) return 0;
        if (point.comparePoint(unit.el, unit.el.childNodes.length) < 0) return unit.text.length;
        const walker = document.createTreeWalker(unit.el, NodeFilter.SHOW_TEXT);
        let length = 0;
        let current;
        while ((current = walker.nextNode())) {
          if (!isOwnText(current, unit)) continue;
          if (point.startContainer === current) return length + Math.min(point.startOffset, current.nodeValue.length);
          if (point.comparePoint(current, 0) > 0) return length;
          length += current.nodeValue.length;
        }
        return length;
      };
      const unitNear = (node, offset, forward) => {
        const element = node.nodeType === 1 ? node : node.parentElement;
        const found = element ? element.closest("[data-w-start]") : null;
        const unit = found ? byElement.get(found) : null;
        if (unit && unit.count) return unit;
        // A boundary outside every unit (select-all, a point on the reading body itself, a selection that runs on
        // past the last paragraph): by position, the last unit that begins at or before it; for a selection's start,
        // the unit after that when the boundary lies past the first one's end.
        if (!lookup.length) return null;
        const probe = document.createRange();
        try { probe.setStart(node, offset); } catch { return forward ? lookup[0] : lookup[lookup.length - 1]; }
        probe.collapse(true);
        let low = 0;
        let high = lookup.length - 1;
        let at = -1;
        while (low <= high) {
          const middle = (low + high) >> 1;
          if (probe.comparePoint(lookup[middle].el, 0) <= 0) { at = middle; low = middle + 1; } else high = middle - 1;
        }
        if (at < 0) return lookup[0];
        if (forward && probe.comparePoint(lookup[at].el, 0) < 0 && at + 1 < lookup.length) return lookup[at + 1];
        return lookup[at];
      };

      // The words a range touches inside one spanned unit: the test the reader has always used.
      const touchedIn = (unit, range) => {
        if (!unit.hydrated) return null;
        const hits = [];
        for (const span of unit.spans) if (span && range.intersectsNode(span)) hits.push(span);
        return hits;
      };
      // The words a selection touches, as anchor indices. A paragraph that is spanned answers exactly as it always
      // has. One that is still plain text is read by position: the first word that ends after the selection starts,
      // and the last word that begins before it ends. That is what the reader has always answered for a selection made
      // with a pointer, which never counts a word when the selection only starts or ends in the space beside it. (The
      // engine's own test depends on which text node a boundary was filed under, which plain text cannot know.)
      // At the two ends of a paragraph there is no space to file the boundary under, and the reader has always
      // counted the paragraph's last word when a selection begins right after it, and its first word when a selection
      // ends right before it (the first measured with real pointer presses). Plain text answers the same there, and
      // the same for a selection that runs on past the last paragraph.
      const rangeFor = (range) => {
        if (!range.intersectsNode(body)) return null;
        const first = unitNear(range.startContainer, range.startOffset, true);
        const last = unitNear(range.endContainer, range.endOffset, false);
        if (!first || !last) return null;
        const head = touchedIn(first, range);
        const tail = first === last ? head : touchedIn(last, range);
        let from = -1;
        let to = -1;
        if (head) { if (head.length) from = Number(head[0].dataset.i); }
        else {
          let opened = firstEndingAfter(first, charInUnit(first, range.startContainer, range.startOffset));
          // A selection that begins at or past the end of the paragraph counts its last word.
          if (opened < 0 && first !== last) opened = first.count - 1;
          if (opened >= 0) from = first.start + Math.min(opened, first.count - 1);
        }
        if (tail) { if (tail.length) to = Number(tail[tail.length - 1].dataset.i); }
        else {
          const at = charInUnit(last, range.endContainer, range.endOffset);
          let closed = lastStartingBefore(last, at);
          // One that ends at the paragraph's first word, or past its last, counts that word.
          if (closed < 0 && first !== last) closed = at >= last.text.length ? last.count - 1 : 0;
          if (closed >= 0 && closed < last.count) to = last.start + closed;
        }
        const after = neighbour(first, 1);
        const before = neighbour(last, -1);
        if (from < 0 && first !== last) from = after ? after.start : (tail && tail.length ? Number(tail[0].dataset.i) : -1);
        if (to < 0 && first !== last) to = before ? before.start + before.count - 1 : (head && head.length ? Number(head[head.length - 1].dataset.i) : -1);
        if (from < 0 || to < 0 || from > to) return null;
        return { from: String(from), to: String(to) };
      };
      // The point inside a unit's own text at character position `at`, as the engine's caret would give it.
      const ownPoint = (unit, at) => {
        const walker = document.createTreeWalker(unit.el, NodeFilter.SHOW_TEXT);
        let length = 0;
        let current;
        while ((current = walker.nextNode())) {
          if (!isOwnText(current, unit)) continue;
          if (length + current.nodeValue.length >= at) return [current, Math.min(at - length, current.nodeValue.length)];
          length += current.nodeValue.length;
        }
        return null;
      };
      // The word under a point, spanning its unit first if the text is still plain.
      const pointToIndex = (x, y) => {
        let node = null;
        let offset = 0;
        const position = document.caretPositionFromPoint ? document.caretPositionFromPoint(x, y) : null;
        if (position) { node = position.offsetNode; offset = position.offset; }
        else {
          const range = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
          if (range) { node = range.startContainer; offset = range.startOffset; }
        }
        if (!node || !body.contains(node)) return null;
        const unit = unitNear(node, offset, true);
        if (!unit) return null;
        const at = charInUnit(unit, node, offset);
        const { starts, ends } = bounds(unit);
        // The reader has always taken the word under the pointer, and nothing at all when the pointer is in the space
        // between words. A character position alone cannot tell a click at the end of a word from a click in the
        // space after it, so the box of each word nearby is measured and the point must be inside one.
        let k = lastStartingBefore(unit, at, true);
        if (k < 0) k = 0;
        for (const candidate of [k, k + 1]) {
          if (candidate < 0 || candidate >= starts.length) continue;
          const from = ownPoint(unit, starts[candidate]);
          const to = ownPoint(unit, ends[candidate]);
          if (!from || !to) continue;
          const range = document.createRange();
          range.setStart(from[0], from[1]);
          range.setEnd(to[0], to[1]);
          const box = range.getBoundingClientRect();
          if (x >= box.left && x <= box.right && y >= box.top - 1 && y <= box.bottom + 1) return unit.start + candidate;
        }
        return null;
      };
      const wordFromEvent = (event) => {
        const hit = event.target && event.target.closest ? event.target.closest(".word") : null;
        if (hit) return hit;
        if (!windowed || (!event.clientX && !event.clientY)) return null;
        const index = pointToIndex(event.clientX, event.clientY);
        return index === null ? null : ensure(index);
      };

      const decorate = (index, classes = [], { title = "", attach = null } = {}) => {
        const unit = unitAt(index);
        if (!unit) return false;
        const record = state(index);
        for (const name of classes) record.classes.add(name);
        if (title) record.title = title;
        if (attach) record.attach = attach;
        if (unit.hydrated) paint(unit);
        return true;
      };
      // Takes one class off every word that carries it, and what came with it (its title, its child element).
      const undecorate = (className) => {
        for (const [index, record] of decorated) {
          if (!record.classes.has(className)) continue;
          const unit = unitAt(index);
          const span = unit && unit.hydrated ? unit.spans[index - unit.start] : null;
          if (span) {
            span.classList.remove(className);
            if (record.title) span.removeAttribute("title");
            for (const child of span.querySelectorAll(":scope > .interlinear-gloss")) child.remove();
          }
          record.classes.delete(className);
          record.title = "";
          record.attach = null;
          if (!record.classes.size) decorated.delete(index);
        }
      };
      const spanAt = (index) => {
        const unit = unitAt(Number(index));
        return unit && unit.hydrated ? unit.spans[Number(index) - unit.start] || null : null;
      };
      const ensure = (index) => {
        const unit = unitAt(Number(index));
        if (!unit) return null;
        if (!unit.hydrated) hydrate(unit);
        return unit.spans[Number(index) - unit.start] || null;
      };
      const hydrateElement = (element) => {
        const owner = element && element.closest ? element.closest("[data-w-start]") : null;
        const unit = owner ? byElement.get(owner) : null;
        if (unit) hydrate(unit);
        return unit || null;
      };
      // Puts a paragraph back to plain text, when nothing live refers to it.
      const dehydrateElement = (element) => {
        const owner = element && element.closest ? element.closest("[data-w-start]") : null;
        const unit = owner ? byElement.get(owner) : null;
        if (unit && unit.hydrated && canRelease(unit)) dehydrate(unit);
        return unit ? { released: !unit.hydrated } : null;
      };
      const unitOfElement = (element) => {
        const owner = element && element.closest ? element.closest("[data-w-start]") : null;
        return owner ? byElement.get(owner) || null : null;
      };
      // A unit goes back to plain text only when something live refers to it: a selection running through it. What has
      // been said about its words (a note, a gloss, a mark, the composer's chosen word) is kept by index and put back on
      // the words whenever the unit is spanned again, so an annotated paragraph is released like any other. A class's
      // notes on a hundred paragraphs would otherwise leave about a hundred paragraphs' worth of spans in the page for
      // as long as it stayed open.
      const canRelease = (unit) => {
        const selection = window.getSelection();
        if (selection && !selection.isCollapsed && selection.containsNode(unit.el, true)) return false;
        return true;
      };
      const onChange = (listener) => listeners.push(listener);

      if (windowed) {
        // The page corrects the scroll itself when a paragraph above the view changes height (see holdView), and it is
        // the only one to do so. Two corrections, the browser's and the page's, would add up to a jump the other way,
        // so the browser's own is switched off for this page. Nothing else on these pages changes the layout above the
        // reader: no web fonts arrive and no images load.
        document.documentElement.style.overflowAnchor = "none";
        // Positions are read in one pass and the changes made in another. Reading a position between one change and
        // the next would make the browser work the whole layout out again for every paragraph changed.
        const release = () => {
          const margin = window.innerHeight * 2.5;
          const letting = [...live].map((unit) => ({ unit, rect: unit.el.getBoundingClientRect() }))
            .filter(({ unit, rect }) => (rect.bottom < -margin || rect.top > window.innerHeight + margin) && canRelease(unit));
          for (const { unit, rect } of letting) dehydrate(unit, rect);
        };
        const spanNear = () => {
          const margin = window.innerHeight;
          const near = lookup.map((unit) => ({ unit, rect: unit.el.getBoundingClientRect() }))
            .filter(({ rect }) => rect.bottom > -margin && rect.top < window.innerHeight + margin);
          for (const { unit, rect } of near) hydrate(unit, rect);
        };
        let frame = 0;
        const schedule = () => {
          if (frame) return;
          frame = window.requestAnimationFrame(() => { frame = 0; release(); });
        };
        if ("IntersectionObserver" in window) {
          const near = new IntersectionObserver((entries) => {
            for (const entry of entries) if (entry.isIntersecting) hydrate(byElement.get(entry.target), entry.boundingClientRect);
          }, { rootMargin: "100% 0px" });
          const far = new IntersectionObserver(schedule, { rootMargin: "250% 0px" });
          for (const unit of lookup) { near.observe(unit.el); far.observe(unit.el); }
        } else {
          let pending = 0;
          window.addEventListener("scroll", () => {
            if (pending) return;
            pending = window.setTimeout(() => { pending = 0; spanNear(); release(); }, 120);
          }, { passive: true });
        }
        // The words already on screen are spanned before the first paint, so they answer a click at once.
        spanNear();
      }

      return {
        body, windowed, total, units, unitAt, spanAt, ensure, hydrateElement, dehydrateElement, unitOfElement, rangeFor, pointToIndex, wordFromEvent,
      tokenText, tokenList, firstIndexWhere, firstIndexByKeys, decorate, undecorate,
        setBaseClass: (name) => {
          if (baseClass === name) return;
          baseClass = name;
          for (const unit of lookup) if (unit.hydrated) for (const span of unit.spans) if (span) span.classList.toggle(name, Boolean(name));
        },
        onChange,
      };
    })();
    window.__jollimoWords = WordRegistry;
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

    if (findInput && WordRegistry) {
      // Spanning or unspanning a paragraph replaces its text nodes, so painted matches are found again where the
      // reader already is. The page does not move.
      let refreshTimer = 0;
      WordRegistry.onChange(() => {
        if (!findInput.value.trim()) return;
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => {
          findRanges = findMatches(findInput.value.trim());
          if (!findRanges.length) findIndex = 0;
          else if (findIndex >= findRanges.length) findIndex = findRanges.length - 1;
          paintFind();
        }, 150);
      });
    }

    const form = document.getElementById("local-note-form");
    const pop = document.getElementById("composer-pop");
    const popForm = document.getElementById("composer-pop-form");
    // A guest cannot persist a note. Do not show a composer that only fails
    // after they have written in it: wait for the shared /me check, reveal the
    // form for signed-in readers, and leave a clear way in for guests.
    let annotationAllowed = false;
    window.__jollimoMe().then((me) => {
      annotationAllowed = Boolean(me && me.ok);
      if (!form) return;
      if (annotationAllowed) { form.hidden = false; return; }
      const gate = document.createElement("div");
      gate.className = "local-compose annotation-gate";
      const eyebrow = document.createElement("p");
      eyebrow.className = "eyebrow";
      eyebrow.textContent = "literary commentary";
      const copy = document.createElement("p");
      copy.textContent = "Sign in to write an annotation. It will be saved to your Club wall.";
      const signIn = document.createElement("a");
      signIn.href = "/login";
      signIn.textContent = "Sign in to annotate →";
      gate.append(eyebrow, copy, signIn);
      form.replaceWith(gate);
      const annotateButton = document.querySelector("#selection-tool [data-selection-highlight]");
      if (annotateButton) annotateButton.remove();
    });
    const popAnchor = pop?.querySelector("[data-pop-anchor]");
    const popStatus = pop?.querySelector("[data-pop-status]");
    const annotationTaxonomy = (() => {
      try {
        const node = document.getElementById("annotation-taxonomy");
        return node ? JSON.parse(node.textContent || "{}") : {};
      } catch {
        return {};
      }
    })();
    const syncAnnotationSubtypes = (node) => {
      if (!node) return;
      const familySelect = node.querySelector('[name="lens"]');
      const subtypeSelect = node.querySelector('[name="subtype"]');
      if (!familySelect || !subtypeSelect) return;
      const subtypes = annotationTaxonomy[familySelect.value]?.subtypes || [];
      subtypeSelect.replaceChildren(new Option("Subtype — optional", ""));
      for (const subtype of subtypes) subtypeSelect.append(new Option(subtype.label, subtype.id));
      subtypeSelect.disabled = subtypes.length === 0;
      if (!subtypes.length) subtypeSelect.value = "";
    };
    for (const node of [form, popForm]) {
      if (!node) continue;
      const familySelect = node.querySelector('[name="lens"]');
      familySelect?.addEventListener("change", () => syncAnnotationSubtypes(node));
      syncAnnotationSubtypes(node);
    }
    // Annotations always go to the Club wall; there is no private option.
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
        const lens = popForm.querySelector('[name="lens"]').value;
        const subtype = popForm.querySelector('[name="subtype"]')?.value || "";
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
            subtype,
            shared: "yes",
            ...pasteFields(popForm),
          });
            if (window.__JollimoOutbox) {
              await window.__JollimoOutbox.enqueueNote(payload);
              window.__jollimoPasteOrigin?.reset(popForm);
              popStatus.textContent = "Saved on this device · waiting to sync";
            button.disabled = false;
            pop.close();
            return;
          }
          const response = await fetch("/note", { method: "POST", body: payload, credentials: "same-origin" });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.error || "save failed");
          queuePendingReview(data.id);
          popStatus.textContent = "saved — checking before it goes to the club…";
          pop.close();
          setTimeout(() => location.reload(), 150);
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
    window.__jollimoMe().then((data) => {
      isSteward = data?.role === "teacher";
      if (isSteward) updateSelectionAssign();
    });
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
      // The words a selection touches, by index. In a long unit the paragraphs it runs through may be plain text.
      const anchor = WordRegistry ? WordRegistry.rangeFor(range) : (() => {
        const touched = [...reading.querySelectorAll(".word")].filter((word) => range.intersectsNode(word));
        return touched.length ? { from: touched[0].dataset.i || "0", to: touched[touched.length - 1].dataset.i || "0" } : null;
      })();
      const text = selection.toString().replace(/\s+/g, " ").trim();
      if (!anchor || !text) { hideSelectionTool(); return; }
      const rect = range.getBoundingClientRect();
      selectionAnchor = {
        from: anchor.from,
        to: anchor.to,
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
        if (!annotationAllowed) return;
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
        const linksUrl = "/intertext-links?book=" + encodeURIComponent(book) + "&unit=" + encodeURIComponent(unit);
        const linksRequest = window.__jollimoReaderData
          ? window.__jollimoReaderData.then((boot) => {
              if (boot && Array.isArray(boot.intertextLinks)) return { links: boot.intertextLinks };
              return fetch(linksUrl, { credentials: "same-origin" }).then((response) => response.ok ? response.json() : null);
            })
          : fetch(linksUrl, { credentials: "same-origin" }).then((response) => response.ok ? response.json() : null);
        linksRequest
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
        // Words by index, whether or not their paragraph is spanned at the moment.
        const registry = WordRegistry;
        const spanned = registry ? null : [...document.querySelectorAll(".reading-body .word")];
        if (registry ? !registry.total : !spanned.length) return [];
        const valid = (index) => (registry ? Boolean(registry.unitAt(index)) : Boolean(spanned[index]));
        const textOf = (index) => (registry ? registry.tokenText(index) : String(spanned[index]?.textContent || ""));
        const spanOf = (index) => (registry ? registry.ensure(index) : spanned[index]);
        const hasFrom = card.dataset.from !== undefined;
        let from = hasFrom ? Number(card.dataset.from) : -1;
        let to = Number(card.dataset.to || from);
        if (!Number.isFinite(from) || from < 0 || !valid(from)) {
          const quote = String(card.dataset.quote || "").trim().toLowerCase();
          if (!quote) return [];
          const index = registry
            ? registry.firstIndexWhere((token) => quote.includes(token.trim().toLowerCase()) && token.trim())
            : spanned.findIndex((word) => quote.includes(String(word.textContent || "").trim().toLowerCase()) && String(word.textContent || "").trim());
          if (index < 0) return [];
          from = index;
          to = index;
          const quoteWords = quote.split(/\s+/).filter(Boolean);
          let cursor = index;
          for (const token of quoteWords.slice(1)) {
            if (!valid(cursor + 1) || !textOf(cursor + 1).toLowerCase().includes(token.replace(/[^a-z0-9'-]/g, ""))) break;
            cursor += 1;
          }
          to = cursor;
        }
        const first = spanOf(from);
        const last = spanOf(Math.max(from, Math.min(to, (registry ? registry.total : spanned.length) - 1)));
        return first && last ? [first, last] : [];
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
        // One handler for the whole text. It finds the word that was clicked, even where the text is still plain.
        const onWordClick = async (word) => {
            if (!annotationAllowed) return;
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
            // The chosen word is remembered by index, so it is still chosen after its paragraph is spanned again.
            if (WordRegistry) {
              WordRegistry.undecorate("selected");
              WordRegistry.decorate(Number(word.dataset.i), ["selected"]);
            } else {
              document.querySelectorAll(".reading-body .word.selected").forEach((node) => node.classList.remove("selected"));
              word.classList.add("selected");
            }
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
        };
        if (WordRegistry) {
          WordRegistry.setBaseClass("anchorable");
          WordRegistry.body.addEventListener("click", (event) => {
            const word = WordRegistry.wordFromEvent(event);
            if (word) onWordClick(word);
          });
        } else {
          for (const word of document.querySelectorAll(".reading-body .word")) {
            word.classList.add("anchorable");
            word.addEventListener("click", onWordClick);
          }
        }
      }
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const status = form.querySelector("[data-status]");
        const body = form.querySelector("textarea").value.trim();
        const lens = form.querySelector('[name="lens"]').value;
        const subtype = form.querySelector('[name="subtype"]')?.value || "";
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
              subtype,
              shared: "yes",
              ...pasteFields(form),
            });
            if (window.__JollimoOutbox) {
              await window.__JollimoOutbox.enqueueNote(payload);
              form.reset();
              form.dataset.from = "0";
              form.dataset.to = "0";
              form.dataset.quote = "";
              const anchor = form.querySelector("[data-anchor]");
              if (anchor) anchor.textContent = "Click a word to anchor the annotation.";
              if (WordRegistry) WordRegistry.undecorate("selected");
              else document.querySelectorAll(".reading-body .word.selected").forEach((node) => node.classList.remove("selected"));
              status.textContent = "Saved on this device · waiting to sync";
              return;
            }
            const response = await fetch("/note", { method: "POST", body: payload, credentials: "same-origin" });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || "staging save failed");
            queuePendingReview(data.id);
            status.textContent = "saved — checking before it goes to the club…";
            setTimeout(() => location.reload(), 150);
            return;
          }
          const response = await fetch("http://127.0.0.1:4322/api/notes", {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ book: form.dataset.book, chapter: Number(form.dataset.chapter), body, from: 0, to: 2, tag: lens || "commentary", subtype }),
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
          meta.textContent = `local tester · ${data.note?.tag || lens || "commentary"}${subtype ? ` · ${subtype}` : ""}`;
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
      const Engaged = window.JollimoEngagedTime;
      if (reading && Engaged) {
        let engagement = null;
        const sendBeat = async () => {
          if (!engagement) return;
          const sample = engagement.take();
          if (sample.activeMs < 1000) return;
          const endedAt = Date.now();
          const activeMs = Math.min(sample.activeMs, Engaged.MAX_CREDIT_MS);
          const elapsed = Math.round(activeMs) / 1000;
          const beatId = window.crypto && typeof window.crypto.randomUUID === "function"
            ? window.crypto.randomUUID()
            : "beat-" + endedAt.toString(36) + "-" + Math.random().toString(36).slice(2);
          const book = reading.dataset.book || "";
          const chapter = reading.dataset.chapter || "";
          const unit = reading.dataset.unit || "";
          const words = String(WordRegistry ? WordRegistry.total : document.querySelectorAll(".reading-body .word").length);
          try {
            const payload = new URLSearchParams({
              book,
              chapter,
              unit,
              leaf: "0",
              // How many words the unit holds, counted from the page's own numbering, not from the spans on screen.
              words,
              elapsed: String(elapsed),
              beat_v2: "1",
              active_ms: String(Math.round(activeMs)),
              activity_age_ms: String(Math.round(sample.activityAgeMs)),
              beat_id: beatId,
            });
            const response = await fetch(previewOnly ? "/beat" : `${API}/api/beat`, {
              method: "POST",
              body: payload,
              credentials: "same-origin",
              keepalive: true,
            });
            if (!response.ok) throw new Error("Heartbeat not accepted");
          } catch {
            if (previewOnly && window.__JollimoOutbox && window.__JollimoOutbox.enqueueBeat) {
              try {
                await window.__JollimoOutbox.enqueueBeat({
                  at: new Date(endedAt).toISOString(),
                  book, chapter, unit, leaf: 0, words, elapsed,
                  beat_v2: "1",
                  active_ms: Math.round(activeMs),
                  activity_age_ms: Math.round(sample.activityAgeMs),
                  beat_id: beatId,
                });
              } catch {}
            }
          }
        };
        engagement = Engaged.startReader({
          surface: reading.closest("main") || document.body,
          onInterrupt: () => { void sendBeat(); },
        });
        window.setInterval(sendBeat, Engaged.HEARTBEAT_INTERVAL_MS);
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
      window.__jollimoMe()
        .then((data) => {
          if (data) return;
          const submit = definitionForm.querySelector('button[type="submit"]');
          if (submit) submit.disabled = true;
          if (definitionStatus) definitionStatus.textContent = "Sign in to add a gloss.";
        });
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

    // An inline gloss is centered over its word, which can push a long gloss past the edge of a narrow screen. Shift it
    // back inside the viewport without changing its word. Re-run on resize, and whenever WordRegistry re-attaches it.
    const positionGloss = (gloss, node) => {
      gloss.style.left = "";
      gloss.style.transform = "";
      const rect = gloss.getBoundingClientRect();
      const margin = 8;
      const shift = rect.left < margin
        ? margin - rect.left
        : rect.right > window.innerWidth - margin ? window.innerWidth - margin - rect.right : 0;
      if (!shift) return;
      const left = parseFloat(window.getComputedStyle(gloss).left) || 0;
      gloss.style.left = `${left + shift - rect.width / 2}px`;
      gloss.style.transform = "none";
    };
    let glossLayoutFrame = 0;
    window.addEventListener("resize", () => {
      cancelAnimationFrame(glossLayoutFrame);
      glossLayoutFrame = requestAnimationFrame(() => {
        for (const gloss of document.querySelectorAll(".reading-body .interlinear-gloss")) {
          if (gloss.parentElement) positionGloss(gloss, gloss.parentElement);
        }
      });
    });

    const renderGlosses = () => {
      const reading = document.querySelector(".reading-body");
      // A gloss lives on one word, or on a whole phrase starting at its first word, the first time it appears in the
      // text, and is remembered by word index. It is put back whenever that paragraph is spanned again.
      if (WordRegistry) WordRegistry.undecorate("has-gloss");
      for (const node of document.querySelectorAll(".interlinear-gloss")) node.remove();
      for (const node of document.querySelectorAll(".reading-body .word.has-gloss")) node.classList.remove("has-gloss");
      reading?.classList.remove("with-glosses");
      if (!eslLayer) return;
      const best = new Map();
      for (const definition of [...allDefinitions].sort((a, b) => (b.score || 0) - (a.score || 0))) {
        if (definition.language !== glossLanguage) continue;
        const key = cleanWord(definition.word).toLowerCase();
        if (key && !best.has(key)) best.set(key, definition);
      }
      const keyOf = (candidate) => candidate.trim().toLowerCase().replace(/[^a-z'-]/g, "");
      const singleKeys = [...best.keys()].filter((key) => !/\s/.test(key));
      const phraseKeys = [...best.keys()].filter((key) => /\s/.test(key));
      const targets = WordRegistry && singleKeys.length ? WordRegistry.firstIndexByKeys(singleKeys, keyOf) : null;
      const phraseTargets = new Map();
      if (WordRegistry && phraseKeys.length) {
        const wanted = new Map(phraseKeys.map((key) => [key, key.split(/\s+/).map(keyOf).filter(Boolean)]));
        for (const unit of WordRegistry.units) {
          if (!unit.count) continue;
          const keys = WordRegistry.tokenList(unit).map(keyOf);
          for (const [key, parts] of wanted) {
            if (phraseTargets.has(key) || !parts.length) continue;
            for (let at = 0; at + parts.length <= keys.length; at += 1) {
              if (parts.every((part, offset) => keys[at + offset] === part)) {
                phraseTargets.set(key, { start: unit.start + at, count: parts.length });
                break;
              }
            }
          }
        }
      }
      let placed = 0;
      const attachGloss = (definition, node) => {
        // WordRegistry replays attach callbacks whenever a word is re-decorated or its paragraph is spanned again.
        // Replace any gloss already attached to this word so one word never collects duplicates.
        for (const existing of node.querySelectorAll(":scope > .interlinear-gloss")) existing.remove();
        const gloss = document.createElement("span");
        gloss.className = "interlinear-gloss";
        gloss.textContent = definition.body;
        gloss.addEventListener("click", (event) => { event.stopPropagation(); showGloss(definition, node); });
        node.append(gloss);
        positionGloss(gloss, node);
      };
      for (const [word, definition] of best) {
        if (/\s/.test(word)) {
          const target = phraseTargets.get(word);
          if (!target) continue;
          for (let offset = 0; offset < target.count; offset += 1) {
            const attach = offset === 0 ? (node) => attachGloss(definition, node) : null;
            WordRegistry.decorate(target.start + offset, ["has-gloss"], attach ? { attach } : {});
          }
          placed += 1;
          continue;
        }
        const attach = (node) => attachGloss(definition, node);
        if (targets) {
          if (!targets.has(word)) continue;
          WordRegistry.decorate(targets.get(word), ["has-gloss"], { attach });
          placed += 1;
          continue;
        }
        const node = [...document.querySelectorAll(".reading-body .word")].find((candidate) => keyOf(candidate.textContent) === word);
        if (!node) continue;
        node.classList.add("has-gloss");
        attach(node);
        placed += 1;
      }
      reading?.classList.toggle("with-glosses", placed > 0);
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

    let bootDefinitionsUsed = false;
    const loadDefinitions = async () => {
      if (!definitionForm) return;
      if (!bootDefinitionsUsed && window.__jollimoReaderData) {
        bootDefinitionsUsed = true;
        try {
          const boot = await window.__jollimoReaderData;
          if (boot && Array.isArray(boot.definitions)) {
            renderDefinitions(boot.definitions);
            return;
          }
        } catch {}
      }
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
      if (WordRegistry) {
        for (const name of ["structure-mark", "structure-climax", "structure-rising", "structure-falling", "structure-resolution"]) WordRegistry.undecorate(name);
      } else {
        for (const word of document.querySelectorAll(".reading-body .word.structure-mark")) {
          word.classList.remove("structure-mark", "structure-climax", "structure-rising", "structure-falling", "structure-resolution");
        }
      }
      for (const mark of marks) {
        const label = structureLabels[mark.kind] || mark.kind;
        if (WordRegistry) {
          // By index: the mark is kept for its word whether or not the paragraph is spanned.
          WordRegistry.decorate(Number(mark.from_word), ["structure-mark", "structure-" + mark.kind], { title: label });
          continue;
        }
        const word = document.querySelector(`.reading-body .word[data-i="${Number(mark.from_word)}"]`);
        if (!word) continue;
        word.classList.add("structure-mark", "structure-" + mark.kind);
        word.title = label;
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
      window.__jollimoMe()
        .then((data) => {
          if (!data || data.role !== "teacher") {
            structureTab?.remove();
            structurePanel.remove();
          }
        });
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
      if (mode === "esl") {
        loadDefinitions();
        loadGlow();
      }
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
        const word = WordRegistry ? WordRegistry.wordFromEvent(event) : event.target.closest(".word");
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
      if (card && event.target === card && (event.key === "Enter" || event.key === " ")) {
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
          const form = new URLSearchParams({ parent: activeRoot.id, body, ...pasteFields(replyForm) });
          const response = await fetch("/reply", { method: "POST", body: form, credentials: "same-origin" });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.error || "reply failed");
          repliesBox.querySelector(".thread-empty")?.remove();
          repliesBox.append(noteNode({ body, penName: "you", role: "pupil", tag: "reply" }));
          replyCount.textContent = String(Number(replyCount.textContent) + 1);
          textarea.value = "";
          window.__jollimoPasteOrigin?.reset(replyForm);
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
        window.__jollimoPasteOrigin?.reset(replyForm);
        threadStatus.textContent = "reply saved inside the anchor";
      } catch (error) {
        threadStatus.textContent = /read this text/i.test(error.message)
          ? "Read for a few seconds first — Jollimo records reading time every 5 seconds, then post again."
          : error.message;
      } finally {
        button.disabled = false;
      }
    });
  

    // Local-first annotations: show what is saved on this device, then hand a
    // successfully synced note to the normal model-review/share queue.
    (() => {
      const outbox = window.__JollimoOutbox;
      if (!outbox || !form) return;
      const section = document.createElement("section");
      section.id = "local-outbox-notes";
      section.className = "local-outbox-notes";
      section.hidden = true;
      section.setAttribute("aria-label", "Saved on this device");
      section.setAttribute("aria-live", "polite");
      const heading = document.createElement("p");
      heading.className = "eyebrow";
      heading.textContent = "On this device";
      const list = document.createElement("div");
      list.className = "local-outbox-list";
      section.append(heading, list);
      form.parentNode.insertBefore(section, form);

      const sending = new Set();
      let renderQueued = false;
      const redraw = () => {
        if (renderQueued) return;
        renderQueued = true;
        Promise.resolve().then(async () => {
          renderQueued = false;
          try {
            const pending = (await outbox.records()).filter((record) => record.kind === "note");
            list.replaceChildren();
            for (const record of pending) {
              const fields = new URLSearchParams(record.body || "");
              const card = document.createElement("article");
              card.className = "note-card local note-pending";
              card.dataset.outboxId = record.id;
              const quoteText = fields.get("quote") || "";
              const bodyText = fields.get("body") || "";
              if (quoteText) {
                const quote = document.createElement("p");
                quote.className = "note-quote";
                quote.textContent = `“${quoteText}”`;
                card.append(quote);
              }
              const body = document.createElement("p");
              body.className = "note-body";
              body.textContent = bodyText;
              const meta = document.createElement("p");
              meta.className = "note-meta";
              meta.textContent = "you" + (fields.get("tag") ? " · " + fields.get("tag") : "");
              const state = document.createElement("p");
              state.className = "note-outbox-state";
              if (record.status === "failed") state.textContent = "Not saved on Jollimo · " + (record.lastError || "try again later");
              else if (sending.has(record.id)) state.textContent = "Sending to Jollimo…";
              else if (/Sign in/i.test(record.lastError || "")) state.textContent = record.lastError;
              else state.textContent = "Saved on this device · waiting to sync";
              card.append(body, meta, state);
              if (record.status === "failed") {
                const discard = document.createElement("button");
                discard.type = "button";
                discard.className = "note-outbox-discard";
                discard.textContent = "Remove from this device";
                discard.addEventListener("click", () => outbox.removeRecord(record.id).then(redraw, () => {}));
                card.append(discard);
              }
              list.append(card);
            }
            section.hidden = pending.length === 0;
          } catch (error) { /* The reader remains usable if the local queue cannot be read. */ }
        });
      };
      outbox.subscribe((change) => {
        if (!change || !change.record) return;
        if (change.type === "attempt") sending.add(change.record.id);
        else {
          sending.delete(change.record.id);
          if (change.type === "synced" && change.serverId) {
            const fields = new URLSearchParams(change.record.body || "");
            if (fields.get("auto") !== "yes") {
              queuePendingReview(change.serverId);
              processPendingReviews();
            }
          }
        }
        redraw();
      });
      // Resolve the owner before the first redraw so another account's drafts
      // on a shared browser are never shown under the new session.
      if (window.__jollimoMe) {
        window.__jollimoMe().then((me) => {
          if (me && me.code && me.role) outbox.setOwner(me.code, me.role);
          else if (navigator.onLine && outbox.clearOwner) outbox.clearOwner();
        }).catch(() => {}).then(redraw);
      } else {
        redraw();
      }
      outbox.start();
    })();

    // A class-room quote chip opens /book/<slug>/<chapter>/?quote=start-end.
    // Word indices are the reader's fixed anchor contract, so decorate that
    // exact range and bring its first word into view after the page mounts.
    (() => {
      const raw = new URLSearchParams(location.search).get("quote");
      if (!raw || !/^\d+-\d+$/.test(raw)) return;
      const registry = window.__jollimoWords;
      if (!registry || !registry.total) return;
      const [rawStart, rawEnd] = raw.split("-").map(Number);
      if (!Number.isInteger(rawStart) || !Number.isInteger(rawEnd)) return;
      const from = Math.max(0, Math.min(registry.total - 1, rawStart));
      const to = Math.max(from, Math.min(registry.total - 1, rawEnd));
      for (let index = from; index <= to; index += 1) {
        registry.decorate(index, ["quote-target"], { title: "Quoted in the class room" });
      }
      window.requestAnimationFrame(() => {
        const first = registry.ensure(from);
        if (first) first.scrollIntoView({ block: "center", behavior: "instant" });
      });
    })();
