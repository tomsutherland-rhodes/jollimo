/* The class room client.
   One room per class. Posts have flat threads, polls live on top-level cards,
   and "/" and "@" insert atomic smart chips into a contenteditable composer. */
(() => {
  "use strict";

  const root = document.querySelector("[data-room-page]");
  const bootNode = document.getElementById("room-boot");
  if (!root || !bootNode) return;
  let initial = null;
  try { initial = JSON.parse(bootNode.textContent || "null"); } catch { return; }
  if (!initial || !initial.room) return;

  const feed = root.querySelector("[data-feed]");
  const classList = root.querySelector("[data-class-list]");
  const memberList = root.querySelector("[data-members]");
  const memberCount = root.querySelector("[data-member-count]");
  const roomTitle = root.querySelector("[data-room-title]");
  const roomSub = root.querySelector("[data-room-sub]");
  const connectionEl = root.querySelector("[data-connection]");
  const banner = root.querySelector("[data-room-banner]");
  const statusEl = root.querySelector("[data-room-status]");
  const loadMoreBtn = root.querySelector("[data-load-more]");
  const mainComposerHost = root.querySelector("[data-main-composer]");
  const pollDialog = root.querySelector("[data-poll-dialog]");
  const pollForm = root.querySelector("[data-poll-form]");
  const pollOptionsHost = root.querySelector("[data-poll-options]");
  const pollAddBtn = root.querySelector("[data-poll-add]");
  const pollError = root.querySelector("[data-poll-error]");

  const state = {
    data: initial,
    sectionId: initial.room.section.id,
    lastSeq: Number(initial.seq || 0),
    openThreads: new Set(),
    replyDrafts: new Map(),
    replyComposers: new Map(),
    mainComposer: null,
    openPickers: new Set(),
    loading: false,
    reloadQueued: false,
    refreshAgain: false,
    pollToken: 0,
    pollAbort: null,
    pendingActions: new Set(),
    deleteArmed: new Map(),
    bannerTimer: null,
    composing: false,
    pendingFeedRender: null,
    forceNextFeedRender: false,
    lastPollAttempt: null,
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const el = (tag, className = "", text = "") => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== "") node.textContent = text;
    return node;
  };
  const truncate = (value, max = 90) => {
    const text = String(value || "");
    return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
  };
  const initials = (name) => String(name || "?").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "?";
  const hueFor = (name) => {
    let hash = 0;
    for (let i = 0; i < String(name || "").length; i += 1) hash = (hash * 31 + String(name).charCodeAt(i)) >>> 0;
    return hash % 360;
  };
  const avatar = (name, className = "") => {
    const node = el("span", `room-avatar ${className}`.trim(), initials(name));
    node.style.setProperty("--avatar-hue", String(hueFor(name)));
    node.setAttribute("aria-hidden", "true");
    return node;
  };
  const fullTime = (value) => {
    const date = new Date(value || 0);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };
  const shortTime = (value) => {
    const date = new Date(value || 0);
    if (Number.isNaN(date.getTime())) return "";
    const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
    if (seconds < 45) return "just now";
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(date.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
  };
  const timeEl = (value) => {
    const node = el("time", "room-time", shortTime(value));
    node.dateTime = value || "";
    node.title = fullTime(value);
    return node;
  };
  const newClientId = () => {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  };
  const postForm = async (path, fields) => {
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams(fields).toString(),
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok || data.ok === false) throw Object.assign(new Error(data.error || "That action could not be completed."), { status: response.status, data });
    return data;
  };
  const announce = (message) => { if (statusEl) statusEl.textContent = message || ""; };
  const showBanner = (message, kind = "error") => {
    if (!banner) return;
    if (state.bannerTimer) clearTimeout(state.bannerTimer);
    if (!message) { banner.hidden = true; banner.textContent = ""; return; }
    banner.hidden = false;
    banner.className = `room-banner is-${kind}`;
    banner.textContent = message;
    if (kind !== "warn") state.bannerTimer = setTimeout(() => { banner.hidden = true; }, 7000);
  };
  const setConnection = (status) => {
    if (!connectionEl) return;
    connectionEl.classList.toggle("is-live", status === "live");
    connectionEl.classList.toggle("is-away", status !== "live");
    const label = connectionEl.querySelector("span");
    if (label) label.textContent = status === "live" ? "Live" : status === "connecting" ? "Connecting" : "Reconnecting";
  };
  const memberName = (id) => (state.data.members || []).find((member) => member.id === id)?.name || "A reader";

  function roleBadge(author) {
    const badge = el("span", `room-role-badge ${author.isTeacher ? "is-teacher" : "is-student"}`, author.isTeacher ? "Teacher" : "Student");
    return badge;
  }

  function authorLine(author) {
    const wrap = el("span", "room-author-line");
    wrap.append(el("span", "room-author-name", author.name));
    wrap.append(roleBadge(author));
    if (author.isOwner) wrap.append(el("span", "room-owner-mark", "Class lead"));
    if (author.isMe) wrap.append(el("span", "room-you-mark", "You"));
    return wrap;
  }

  function pasteCueNode(cue) {
    if (!cue) return null;
    const node = el("p", "paste-cue room-paste-cue");
    node.title = cue.detail || "";
    node.append(el("strong", "", cue.label || "Paste signal"), document.createTextNode(" " + (cue.text || "")));
    return node;
  }

  const safeHref = (href) => {
    const value = String(href || "");
    return /^\/[A-Za-z0-9/_\-?=&%.#]+$/.test(value) ? value : "#";
  };

  function messageQuoteAnchor(segment, selfId) {
    const anchor = el("a", "room-chip room-quote-chip");
    anchor.href = safeHref(segment.href);
    anchor.dataset.unitKey = segment.unitKey || "";
    anchor.dataset.startWord = String(segment.start ?? "");
    anchor.dataset.endWord = String(segment.end ?? "");
    anchor.setAttribute("aria-label", `Quotation from ${segment.bookTitle || "a book"}: ${segment.text || ""}. Opens in the book at this passage.`);
    const mark = el("span", "room-quote-mark", "“");
    mark.setAttribute("aria-hidden", "true");
    const label = el("span", "room-quote-label", truncate(segment.text, 88));
    const source = el("span", "room-quote-source", `${truncate(segment.bookTitle || "Book", 34)}${segment.chapter ? ` · ${segment.chapter}` : ""}`);
    const pop = el("span", "room-quote-pop");
    const full = el("span", "room-quote-pop-text", `“${segment.text || ""}”`);
    const from = el("span", "room-quote-pop-source", [segment.bookTitle, segment.unitTitle, segment.author].filter(Boolean).join(" · "));
    const open = el("span", "room-quote-pop-open", "Open in book →");
    pop.append(full, from, open);
    anchor.append(mark, label, source, pop);
    return anchor;
  }

  function messageMentionChip(segment, selfId) {
    const chip = el("span", "room-chip room-mention-chip" + (segment.accountId === selfId ? " is-me" : ""), `@${segment.label || "reader"}`);
    chip.dataset.accountId = segment.accountId || "";
    chip.title = `${segment.label || "A classmate"} is in this class`;
    return chip;
  }

  function renderMessageSegments(host, segments, selfId) {
    host.replaceChildren();
    for (const segment of segments || []) {
      if (!segment) continue;
      if (segment.type === "text") host.append(document.createTextNode(segment.text || ""));
      else if (segment.type === "mention") host.append(messageMentionChip(segment, selfId));
      else if (segment.type === "quote") host.append(messageQuoteAnchor(segment, selfId));
    }
  }

  function editableChip(segment) {
    const chip = el("span", `room-chip room-${segment.type}-chip`);
    chip.contentEditable = "false";
    chip.dataset.chip = segment.type;
    if (segment.type === "mention") {
      chip.dataset.accountId = segment.accountId;
      chip.dataset.label = segment.label;
      chip.textContent = `@${segment.label}`;
      chip.title = `Mention ${segment.label}`;
    } else {
      chip.dataset.unitKey = segment.unitKey;
      chip.dataset.startWord = String(segment.startWord ?? segment.start);
      chip.dataset.endWord = String(segment.endWord ?? segment.end);
      chip.dataset.quoteText = segment.text || "";
      chip.dataset.quoteHref = segment.href || "";
      chip.dataset.bookTitle = segment.bookTitle || "";
      chip.dataset.unitTitle = segment.unitTitle || "";
      chip.dataset.author = segment.author || "";
      chip.dataset.genre = segment.genre || "";
      chip.textContent = `“${truncate(segment.text, 72)}”${segment.bookTitle ? ` — ${truncate(segment.bookTitle, 28)}` : ""}`;
      chip.title = `${segment.bookTitle || ""}${segment.unitTitle ? ` · ${segment.unitTitle}` : ""}`;
    }
    return chip;
  }

  function serializeEditor(editor) {
    const out = [];
    const pushText = (raw) => {
      if (!raw) return;
      const text = String(raw).replace(/\u00a0/g, " ");
      if (!text) return;
      const last = out[out.length - 1];
      if (last?.type === "text") last.text += text;
      else out.push({ type: "text", text });
    };
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) { pushText(node.nodeValue); return; }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.dataset?.chip) {
        if (node.dataset.chip === "mention") out.push({ type: "mention", accountId: node.dataset.accountId, label: node.dataset.label });
        else if (node.dataset.chip === "quote") out.push({
          type: "quote",
          unitKey: node.dataset.unitKey,
          startWord: Number(node.dataset.startWord),
          endWord: Number(node.dataset.endWord),
          text: node.dataset.quoteText || "",
          href: node.dataset.quoteHref || "",
          bookTitle: node.dataset.bookTitle || "",
          unitTitle: node.dataset.unitTitle || "",
          author: node.dataset.author || "",
          genre: node.dataset.genre || "",
        });
        return;
      }
      if (node.tagName === "BR") { pushText("\n"); return; }
      const block = /^(DIV|P|LI)$/.test(node.tagName);
      if (block && out.length && !String(out[out.length - 1].text || "").endsWith("\n")) pushText("\n");
      for (const child of node.childNodes) walk(child);
      if (block) pushText("\n");
    };
    for (const child of editor.childNodes) walk(child);
    // Trim only at the outer edges. Spaces between a chip and text are kept so
    // the sentence still reads correctly when rendered.
    while (out.length && out[0].type === "text" && !out[0].text.trim()) out.shift();
    while (out.length && out[out.length - 1].type === "text" && !out[out.length - 1].text.trim()) out.pop();
    if (out[0]?.type === "text") out[0].text = out[0].text.replace(/^\s+/, "");
    const last = out[out.length - 1];
    if (last?.type === "text") last.text = last.text.replace(/\s+$/, "");
    return out.filter((part) => part.type !== "text" || part.text);
  }

  function segmentsToPlain(segments) {
    return (segments || []).map((part) => {
      if (part.type === "text") return part.text || "";
      if (part.type === "mention") return `@${part.label || "reader"}`;
      if (part.type === "quote") return `“${part.text || ""}”`;
      return "";
    }).join("");
  }

  function renderSidebar() {
    if (!classList) return;
    classList.replaceChildren();
    for (const section of state.data.room.sections || []) {
      const link = el("a", "room-class-link" + (section.id === state.sectionId ? " is-current" : ""));
      link.href = `/class-room?section=${encodeURIComponent(section.id)}`;
      link.dataset.sectionLink = section.id;
      link.title = section.name;
      if (section.id === state.sectionId) link.setAttribute("aria-current", "page");
      link.append(el("span", "room-class-hash", "#"), el("span", "room-class-name", section.name));
      classList.append(link);
    }
  }

  function renderHeader() {
    const room = state.data.room;
    if (roomTitle) roomTitle.textContent = room.section.name;
    if (roomSub) {
      const posts = state.data.messages || [];
      const replies = posts.reduce((sum, post) => sum + (post.replies?.length || 0), 0);
      roomSub.textContent = `One room for this class · ${room.memberCount} member${room.memberCount === 1 ? "" : "s"} · ${posts.length} post${posts.length === 1 ? "" : "s"} · ${replies} repl${replies === 1 ? "y" : "ies"}`;
    }
  }

  function renderMembers() {
    if (!memberList) return;
    memberList.replaceChildren();
    const members = state.data.members || [];
    if (memberCount) memberCount.textContent = String(members.length);
    for (const member of members) {
      const item = el("li", "room-member");
      item.append(avatar(member.name, "room-member-avatar"));
      const copy = el("span", "room-member-copy");
      const name = el("span", "room-member-name", member.name);
      if (member.isMe) name.append(el("em", "room-member-you", " (you)"));
      copy.append(name, el("span", "room-member-role", member.isTeacher ? (member.isOwner ? "Teacher · class lead" : "Teacher") : "Student"));
      item.append(copy);
      memberList.append(item);
    }
  }

  function pollBlock(post) {
    const poll = post.poll;
    const wrap = el("div", "room-poll");
    wrap.dataset.poll = post.id;
    const options = el("div", "room-poll-options");
    const total = Number(poll.total || 0);
    const canVote = state.data.room.canPost && !post.locked;
    (poll.options || []).forEach((option, index) => {
      const count = Number(poll.counts?.[index] || 0);
      const pct = total ? Math.round((count / total) * 100) : 0;
      const button = el("button", "room-poll-option" + (poll.myVote === index ? " is-mine" : ""));
      button.type = "button";
      button.dataset.action = "vote";
      button.dataset.poll = post.id;
      button.dataset.option = String(index);
      button.disabled = !canVote || state.pendingActions.has(`vote:${post.id}:${index}`);
      button.setAttribute("aria-pressed", poll.myVote === index ? "true" : "false");
      button.setAttribute("aria-label", `${option}: ${count} vote${count === 1 ? "" : "s"}${total ? `, ${pct}%` : ""}${poll.myVote === index ? ", your choice" : ""}`);
      const label = el("span", "room-poll-label", option);
      const countEl = el("span", "room-poll-count", `${count}${total ? ` · ${pct}%` : ""}`);
      const bar = el("span", "room-poll-bar");
      const fill = el("i");
      fill.style.width = `${pct}%`;
      bar.append(fill);
      button.append(label, countEl, bar);
      options.append(button);
    });
    wrap.append(options);
    const summary = el("p", "room-poll-total");
    const my = Number.isInteger(poll.myVote) && poll.options?.[poll.myVote] ? ` · You chose “${truncate(poll.options[poll.myVote], 40)}”` : "";
    summary.textContent = `${total} vote${total === 1 ? "" : "s"} · tally only, voter names are private${my}${post.locked ? " · voting closed" : (state.data.room.canPost ? " · select an option; you can change it" : "")}`;
    wrap.append(summary);
    return wrap;
  }

  function actionButton(label, action, id, extra = "") {
    const button = el("button", `room-link-btn ${extra}`.trim(), label);
    button.type = "button";
    button.dataset.action = action;
    button.dataset.id = id;
    return button;
  }

  function moderationButtons(post, isReply = false) {
    const wrap = el("span", "room-post-actions");
    const room = state.data.room;
    if (room.canEndorse && isReply) {
      const own = (post.endorsements || []).some((entry) => entry.mine);
      const button = actionButton(own ? "Remove endorsement" : "Endorse", "endorse", post.id, own ? "is-on" : "");
      button.setAttribute("aria-pressed", own ? "true" : "false");
      wrap.append(button);
    }
    if (!isReply && room.canModerate) {
      wrap.append(actionButton(post.pinned ? "Unpin" : "Pin", "pin", post.id));
      wrap.append(actionButton(post.locked ? "Unlock" : "Lock", "lock", post.id));
    }
    if (room.canModerate || post.author.isMe) {
      wrap.append(actionButton("Remove", "delete", post.id, "is-danger"));
    }
    return wrap;
  }

  function threadToggle(post, open) {
    const count = post.replies?.length || 0;
    const button = el("button", "room-thread-toggle", open
      ? (count ? `${count} ${count === 1 ? "reply" : "replies"} · hide` : "Close reply box")
      : (count ? `${count} ${count === 1 ? "reply" : "replies"}` : "Reply"));
    button.type = "button";
    button.dataset.action = "toggle-thread";
    button.dataset.id = post.id;
    button.setAttribute("aria-expanded", open ? "true" : "false");
    return button;
  }

  function replyCard(reply) {
    const item = el("article", "room-reply");
    item.id = `reply-${reply.id}`;
    item.dataset.messageId = reply.id;
    item.append(avatar(reply.author.name, "room-reply-avatar"));
    const main = el("div", "room-reply-main");
    const head = el("div", "room-reply-head");
    head.append(authorLine(reply.author), timeEl(reply.createdAt));
    main.append(head);
    const body = el("div", "room-message-body");
    renderMessageSegments(body, reply.segments, state.data.room.me.id);
    main.append(body);
    const cue = pasteCueNode(reply.pasteCue);
    if (cue) main.append(cue);
    const endorsements = (reply.endorsements || []).map((entry) => entry.name).filter(Boolean);
    if (endorsements.length) {
      const names = endorsements.length === 1 ? endorsements[0] : endorsements.length === 2 ? `${endorsements[0]} and ${endorsements[1]}` : `${endorsements.slice(0, -1).join(", ")} and ${endorsements[endorsements.length - 1]}`;
      const badge = el("p", "room-endorsed");
      badge.append(el("span", "room-endorsed-mark", "✓"), document.createTextNode(` Endorsed by ${names}`));
      main.append(badge);
    }
    const actions = moderationButtons(reply, true);
    if (actions.childNodes.length) main.append(actions);
    item.append(main);
    return item;
  }

  function threadBlock(post, open) {
    const wrap = el("div", "room-replies");
    wrap.id = `thread-${post.id}`;
    if (!open) { wrap.hidden = true; return wrap; }
    for (const reply of post.replies || []) wrap.append(replyCard(reply));
    if (!post.replies?.length) wrap.append(el("p", "room-no-replies", "No replies yet. Start the thread."));
    if (post.locked) {
      wrap.append(el("p", "room-locked-note", "This thread is locked. The conversation stays readable, but new replies are closed."));
    } else if (state.data.room.canPost) {
      const host = el("div", "room-reply-composer");
      host.dataset.replyComposer = post.id;
      wrap.append(host);
    } else {
      wrap.append(el("p", "room-no-replies", "Only members of this class can reply."));
    }
    return wrap;
  }

  function postCard(post) {
    const open = state.openThreads.has(post.id);
    const article = el("article", "room-post" + (post.pinned ? " is-pinned" : "") + (post.locked ? " is-locked" : ""));
    article.id = `message-${post.id}`;
    article.dataset.messageId = post.id;
    article.append(avatar(post.author.name, "room-post-avatar"));
    const main = el("div", "room-post-main");
    const head = el("div", "room-post-head");
    head.append(authorLine(post.author), timeEl(post.createdAt));
    if (post.pinned) head.append(el("span", "room-pin-badge", "Pinned"));
    if (post.locked) head.append(el("span", "room-lock-badge", "Locked"));
    if (post.kind === "poll") head.append(el("span", "room-kind-badge", "Poll"));
    main.append(head);
    const body = el("div", "room-message-body");
    renderMessageSegments(body, post.segments, state.data.room.me.id);
    main.append(body);
    const cue = pasteCueNode(post.pasteCue);
    if (cue) main.append(cue);
    if (post.poll) main.append(pollBlock(post));
    const foot = el("div", "room-post-foot");
    foot.append(threadToggle(post, open), moderationButtons(post));
    main.append(foot);
    if (open) main.append(threadBlock(post, true));
    article.append(main);
    return article;
  }

  function emptyFeed() {
    const box = el("div", "room-empty");
    const kicker = el("p", "room-loading-kicker", "The room is quiet");
    const heading = el("h2", "", "Start with a question.");
    const copy = el("p", "", state.data.room.canPost
      ? "Ask the class something, share a thought, quote a passage with /, or start a poll."
      : "When a member posts, it will appear here.");
    box.append(kicker, heading, copy);
    return box;
  }

  function focusAndRestore(selector, atEnd = true) {
    const node = root.querySelector(selector);
    if (!node) return;
    const editor = node.querySelector("[data-room-editor]");
    if (!editor) return;
    editor.focus({ preventScroll: true });
    if (atEnd) {
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }

  function renderFeed({ keepFocus = false, target = "" } = {}) {
    if (!feed) return;
    if (!state.forceNextFeedRender) {
      const activeNow = document.activeElement;
      if (state.composing || activeNow?.closest?.("[data-room-editor]")) {
        // Do not destroy a composer while someone is typing (or an IME is
        // composing). Keep the latest request and replay it when they leave.
        state.pendingFeedRender = { keepFocus, target };
        return;
      }
    }
    state.forceNextFeedRender = false;
    for (const entry of [...state.openPickers]) {
      if (!entry.shell.isConnected) {
        state.openPickers.delete(entry);
        try { entry.close(); } catch {}
      }
    }
    const active = document.activeElement;
    const focusedReplyHost = active?.closest?.("[data-reply-composer]");
    const focusedRoot = focusedReplyHost?.dataset.replyComposer || "";
    const activeEditor = active?.closest?.("[data-room-editor]");
    const focusedMain = Boolean(activeEditor) && !focusedReplyHost;
    const scrollY = window.scrollY;
    const feedScroll = feed.scrollTop;
    state.replyComposers.clear();
    const fragment = document.createDocumentFragment();
    const messages = state.data.messages || [];
    if (!messages.length) fragment.append(emptyFeed());
    else for (const post of messages) fragment.append(postCard(post));
    feed.replaceChildren(fragment);
    if (loadMoreBtn) loadMoreBtn.hidden = !state.data.hasMore;
    for (const post of messages) {
      if (!state.openThreads.has(post.id) || post.locked || !state.data.room.canPost) continue;
      const host = feed.querySelector(`[data-reply-composer="${CSS.escape(post.id)}"]`);
      if (!host) continue;
      const controller = createComposer({ rootId: post.id, compact: true });
      host.replaceChildren(controller.element);
      state.replyComposers.set(post.id, controller);
      const draft = state.replyDrafts.get(post.id);
      if (draft?.length) controller.setSegments(draft);
    }
    window.scrollTo(0, scrollY);
    feed.scrollTop = feedScroll;
    if (keepFocus && focusedRoot && root.querySelector(`[data-reply-composer="${CSS.escape(focusedRoot)}"]`)) {
      focusAndRestore(`[data-reply-composer="${CSS.escape(focusedRoot)}"]`);
    } else if (keepFocus && focusedMain && state.mainComposer) {
      state.mainComposer.focus();
    }
    if (target) {
      const targetNode = document.getElementById(target) || document.getElementById(`message-${target}`);
      if (targetNode) targetNode.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }

  function resetMainComposer() {
    for (const entry of [...state.openPickers]) {
      if (entry.shell.closest("[data-main-composer]")) {
        try { entry.close(); } catch {}
      }
    }
    state.mainComposer = null;
    if (mainComposerHost) mainComposerHost.replaceChildren();
  }

  function ensureMainComposer() {
    if (!mainComposerHost) return;
    if (!state.data.room.canPost) {
      state.mainComposer = null;
      mainComposerHost.replaceChildren(el("p", "room-readonly-note", "You can read this room, but only class members can post in it."));
      return;
    }
    if (state.mainComposer && mainComposerHost.contains(state.mainComposer.element)) return;
    const controller = createComposer({ rootId: null, compact: false });
    mainComposerHost.replaceChildren(controller.element);
    state.mainComposer = controller;
  }

  function renderAll(options = {}) {
    renderSidebar();
    renderHeader();
    renderMembers();
    renderFeed(options);
    ensureMainComposer();
  }

  function flushPendingFeedRender() {
    const activeNow = document.activeElement;
    if (!state.pendingFeedRender || state.composing || activeNow?.closest?.("[data-room-editor]")) return;
    const pending = state.pendingFeedRender;
    state.pendingFeedRender = null;
    renderFeed(pending);
  }

  function applySnapshot(data, { mergeOlder = false } = {}) {
    if (!data || !data.room) return;
    if (mergeOlder) {
      const byId = new Map((state.data.messages || []).map((message) => [message.id, message]));
      for (const message of data.messages || []) byId.set(message.id, message);
      const merged = [...byId.values()].sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return Boolean(b.pinned) ? 1 : -1;
        return String(b.createdAt).localeCompare(String(a.createdAt));
      });
      state.data = {
        ...state.data,
        messages: merged,
        hasMore: data.hasMore,
        nextBefore: data.nextBefore,
      };
    } else {
      state.data = data;
      state.lastSeq = Number(data.seq || 0);
    }
  }

  async function fetchRoomData(sectionId, before = "") {
    const params = new URLSearchParams({ section: sectionId });
    if (before) params.set("before", before);
    const thread = new URLSearchParams(location.search).get("thread");
    if (thread && !before) params.set("thread", thread);
    const root = new URLSearchParams(location.search).get("root");
    if (root && !before) params.set("root", root);
    const response = await fetch(`/room-data?${params.toString()}`, { credentials: "same-origin", cache: "no-store" });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok || data.ok === false) throw new Error(data.error || "The room could not be loaded.");
    return data;
  }

  async function refreshRoom({ showSkeleton = false } = {}) {
    if (state.loading) { state.reloadQueued = true; return; }
    state.loading = true;
    if (showSkeleton) feed.replaceChildren(el("div", "room-loading", "Loading the class room…"));
    try {
      const data = await fetchRoomData(state.sectionId);
      if (!data.room) { showBanner("That class room is no longer available.", "error"); return; }
      if (data.room.section.id !== state.sectionId) return;
      applySnapshot(data);
      renderAll({ keepFocus: true });
    } catch {
      setConnection("reconnecting");
      if (!state.data.messages?.length) showBanner("The room could not be loaded. Check your connection and try again.", "warn");
    } finally {
      state.loading = false;
      if (state.reloadQueued) {
        state.reloadQueued = false;
        refreshRoom();
      }
    }
  }

  async function loadOlder() {
    if (!state.data.hasMore || !state.data.nextBefore || state.loading) return;
    state.loading = true;
    if (loadMoreBtn) { loadMoreBtn.disabled = true; loadMoreBtn.textContent = "Loading earlier posts…"; }
    try {
      const data = await fetchRoomData(state.sectionId, state.data.nextBefore);
      if (!data.room) return;
      applySnapshot(data, { mergeOlder: true });
      renderFeed({ keepFocus: true });
    } catch {
      showBanner("Earlier posts could not be loaded. Try again in a moment.", "warn");
    } finally {
      state.loading = false;
      if (loadMoreBtn) { loadMoreBtn.disabled = false; loadMoreBtn.textContent = "Load earlier posts"; }
    }
  }

  function startEventLoop() {
    const token = ++state.pollToken;
    if (state.pollAbort) state.pollAbort.abort();
    (async () => {
      while (token === state.pollToken) {
        if (document.hidden) { await sleep(1000); continue; }
        const controller = new AbortController();
        state.pollAbort = controller;
        const timeout = setTimeout(() => controller.abort(), 12000);
        try {
          const params = new URLSearchParams({ section: state.sectionId, after: String(state.lastSeq), wait: "1" });
          const response = await fetch(`/room-events?${params.toString()}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal });
          if (token !== state.pollToken) break;
          if (!response.ok) throw new Error("events unavailable");
          const data = await response.json();
          setConnection("live");
          if (data.changed) await refreshRoom();
        } catch (error) {
          if (token !== state.pollToken) break;
          if (error?.name !== "AbortError" || !document.hidden) {
            setConnection("reconnecting");
            await sleep(1600);
          }
        } finally {
          clearTimeout(timeout);
        }
        if (token !== state.pollToken) break;
      }
    })();
  }

  async function switchSection(sectionId, { push = true } = {}) {
    if (!sectionId || sectionId === state.sectionId) return;
    const previousSection = state.sectionId;
    const previousData = state.data;
    const previousSeq = state.lastSeq;
    const previousOpenThreads = new Set(state.openThreads);
    const previousDrafts = new Map(state.replyDrafts);
    const previousDeleteArmed = new Map(state.deleteArmed);
    const previousUrl = location.pathname + location.search + location.hash;
    const previousLoading = state.loading;
    const previousReloadQueued = state.reloadQueued;
    const switchToken = (state.switchToken || 0) + 1;
    state.switchToken = switchToken;
    state.pollToken += 1;
    if (state.pollAbort) state.pollAbort.abort();
    resetMainComposer();
    state.openThreads.clear();
    state.replyDrafts.clear();
    state.replyComposers.clear();
    state.deleteArmed.clear();
    state.sectionId = sectionId;
    state.lastSeq = 0;
    state.loading = false;
    state.reloadQueued = false;
    setConnection("connecting");
    showBanner("");
    if (push) {
      const url = new URL(location.href);
      url.searchParams.set("section", sectionId);
      url.searchParams.delete("thread");
      url.hash = "";
      history.pushState({}, "", url.pathname + url.search);
    }
    if (feed) feed.replaceChildren(el("div", "room-loading", "Opening the class room…"));
    if (loadMoreBtn) loadMoreBtn.hidden = true;
    try {
      const data = await fetchRoomData(sectionId);
      if (!data.room) throw new Error(data.error || "That class room is no longer available.");
      if (data.room.section.id !== state.sectionId) return;
      applySnapshot(data);
      renderAll();
      startEventLoop();
      document.title = `${data.room.section.name} · Class room`;
    } catch (error) {
      // Keep the previous room usable instead of stranding the reader on an
      // empty screen with no polling loop.
      if (state.switchToken !== switchToken) return;
      state.sectionId = previousSection;
      state.data = previousData;
      state.lastSeq = previousSeq;
      state.openThreads = previousOpenThreads;
      state.replyDrafts = previousDrafts;
      state.deleteArmed = previousDeleteArmed;
      state.loading = previousLoading;
      state.reloadQueued = previousReloadQueued;
      if (push) history.replaceState({}, "", previousUrl);
      renderAll();
      startEventLoop();
      showBanner(error?.message || "That class room could not be opened.", "error");
    }
  }

  async function performAction(action, id, extra = {}) {
    if (!id || state.pendingActions.has(`${action}:${id}`)) return;
    state.pendingActions.add(`${action}:${id}`);
    try {
      if (action === "vote") {
        await postForm("/room-poll-vote", { message: id, option_index: String(extra.optionIndex) });
        await refreshRoom();
        announce("Your vote was saved.");
      } else if (action === "endorse") {
        const current = findMessage(id);
        const own = current?.endorsements?.some((entry) => entry.mine);
        await postForm("/room-endorse", { message: id });
        await refreshRoom();
        announce(own ? "Endorsement removed." : "Reply endorsed.");
      } else if (action === "pin") {
        const current = state.data.messages.find((message) => message.id === id);
        await postForm("/room-pin", { message: id, pinned: current?.pinned ? "false" : "true" });
        await refreshRoom();
        announce(current?.pinned ? "Post unpinned." : "Post pinned.");
      } else if (action === "lock") {
        const current = state.data.messages.find((message) => message.id === id);
        await postForm("/room-lock", { message: id, locked: current?.locked ? "false" : "true" });
        await refreshRoom();
        announce(current?.locked ? "Thread unlocked." : "Thread locked.");
      } else if (action === "delete") {
        await postForm("/room-delete", { message: id });
        state.openThreads.delete(id);
        state.replyDrafts.delete(id);
        await refreshRoom();
        announce("Message removed.");
      }
    } catch (error) {
      showBanner(error?.message || "That action could not be completed.", "error");
    } finally {
      state.pendingActions.delete(`${action}:${id}`);
    }
  }

  function findMessage(id) {
    for (const post of state.data.messages || []) {
      if (post.id === id) return post;
      const reply = post.replies?.find((entry) => entry.id === id);
      if (reply) return reply;
    }
    return null;
  }

  function handleFeedClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    const id = button.dataset.id || button.dataset.poll;
    if (action === "vote") {
      performAction("vote", button.dataset.poll, { optionIndex: Number(button.dataset.option) });
      return;
    }
    if (action === "toggle-thread") {
      if (state.openThreads.has(id)) state.openThreads.delete(id);
      else state.openThreads.add(id);
      renderFeed({ target: state.openThreads.has(id) ? `thread-${id}` : "" });
      if (state.openThreads.has(id)) {
        const post = state.data.messages.find((message) => message.id === id);
        if (post && !post.locked && state.data.room.canPost) {
          setTimeout(() => focusAndRestore(`[data-reply-composer="${CSS.escape(id)}"]`), 0);
        }
      }
      return;
    }
    if (action === "delete") {
      const now = Date.now();
      const armed = state.deleteArmed.get(id);
      if (!armed || armed < now) {
        state.deleteArmed.set(id, now + 4000);
        const original = button.textContent;
        button.textContent = "Remove?";
        button.dataset.armed = "true";
        setTimeout(() => {
          if (button.isConnected && state.deleteArmed.get(id) && state.deleteArmed.get(id) <= Date.now()) {
            state.deleteArmed.delete(id);
            button.textContent = original;
            button.dataset.armed = "false";
          }
        }, 4000);
        return;
      }
      state.deleteArmed.delete(id);
      button.disabled = true;
      performAction("delete", id);
      return;
    }
    if (action === "endorse" || action === "pin" || action === "lock") {
      button.disabled = true;
      performAction(action, id);
    }
  }

  function handleFeedKeydown(event) {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches("button[data-action]")) {
      // Buttons already fire click on Enter/Space; do nothing and let the browser handle it.
    }
  }

  // ---------------------------------------------------------------------------------------------
  // COMPOSER — one text editor, inline atomic chips, and a listbox for / and @.
  function createComposer({ rootId = null, compact = false }) {
    const shell = el("div", "room-composer-shell" + (compact ? " is-compact" : ""));
    const form = el("form", "room-composer");
    form.dataset.pasteOrigin = "";
    form.noValidate = true;
    const tools = el("div", "room-composer-tools");
    const quoteBtn = el("button", "room-tool-btn");
    quoteBtn.type = "button";
    quoteBtn.dataset.tool = "quote";
    quoteBtn.setAttribute("aria-label", "Quote a passage from any book (/)");
    quoteBtn.append(el("kbd", "", "/"), document.createTextNode(" Quote"));
    const mentionBtn = el("button", "room-tool-btn");
    mentionBtn.type = "button";
    mentionBtn.dataset.tool = "mention";
    mentionBtn.setAttribute("aria-label", "Mention a class member (@)");
    mentionBtn.append(el("kbd", "", "@"), document.createTextNode(" Mention"));
    tools.append(quoteBtn, mentionBtn);
    if (!rootId) {
      const pollBtn = el("button", "room-tool-btn");
      pollBtn.type = "button";
      pollBtn.dataset.tool = "poll";
      pollBtn.setAttribute("aria-label", "Start a poll");
      pollBtn.append(el("span", "room-tool-glyph", "▤"), document.createTextNode(" Poll"));
      tools.append(pollBtn);
    }
    tools.append(el("span", "room-composer-hint", compact ? "Use / for a quote, @ for a person" : "Enter sends · Shift + Enter for a new line"));
    const editor = el("div", "room-editor");
    editor.contentEditable = "true";
    editor.dataset.roomEditor = "";
    editor.dataset.pasteBody = "";
    editor.setAttribute("role", "textbox");
    editor.setAttribute("aria-multiline", "true");
    editor.setAttribute("aria-label", rootId ? "Write a reply" : "Write a question, message, or thought");
    editor.dataset.placeholder = rootId ? "Reply to this thread…" : "Ask the class a question, or share a thought…";
    editor.spellcheck = true;
    const foot = el("div", "room-composer-foot");
    const errorEl = el("p", "room-composer-error");
    errorEl.setAttribute("role", "alert");
    const submitBtn = el("button", "room-send-btn", rootId ? "Reply" : "Send");
    submitBtn.type = "submit";
    foot.append(errorEl, submitBtn);
    form.append(tools, editor, foot);

    const picker = el("div", "room-picker");
    picker.hidden = true;
    picker.dataset.picker = "";
    const pickerHead = el("div", "room-picker-head");
    const pickerLabel = el("span", "room-picker-label", "Find a passage");
    pickerHead.append(pickerLabel, el("kbd", "", "Esc"));
    const pickerSearch = el("input", "room-picker-search");
    pickerSearch.type = "search";
    pickerSearch.placeholder = "Search words from any book…";
    pickerSearch.autocomplete = "off";
    pickerSearch.spellcheck = false;
    pickerSearch.setAttribute("role", "combobox");
    pickerSearch.setAttribute("aria-autocomplete", "list");
    pickerSearch.setAttribute("aria-expanded", "true");
    pickerSearch.setAttribute("aria-label", "Quote search");
    const pickerResults = el("div", "room-picker-results");
    pickerResults.setAttribute("role", "listbox");
    pickerResults.id = `room-picker-results-${Math.random().toString(36).slice(2)}`;
    pickerSearch.setAttribute("aria-controls", pickerResults.id);
    const pickerFoot = el("p", "room-picker-foot");
    pickerFoot.textContent = "Type at least 2 letters. ↑ ↓ to move, Enter to insert, Esc to close.";
    picker.append(pickerHead, pickerSearch, pickerResults, pickerFoot);
    shell.append(form, picker);

    let current = null;
    let submitting = false;
    let lastAttempt = { key: "", clientId: "" };
    let openEntry = null;
    const pickerState = { kind: "quote", range: null, results: [], members: [], selected: 0, abort: null, timer: null, query: "" };

    function setError(message) { errorEl.textContent = message || ""; }
    function setBusy(busy) {
      submitting = busy;
      submitBtn.disabled = busy;
      submitBtn.textContent = busy ? (rootId ? "Replying…" : "Sending…") : (rootId ? "Reply" : "Send");
    }
    function focusAtEnd() {
      editor.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
    function currentRange() {
      const selection = window.getSelection();
      if (selection?.rangeCount && editor.contains(selection.anchorNode)) {
        return { range: selection.getRangeAt(0).cloneRange(), selection };
      }
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      return { range, selection };
    }
    function saveCaretRange() {
      const selection = window.getSelection();
      if (selection?.rangeCount && editor.contains(selection.anchorNode)) return selection.getRangeAt(0).cloneRange();
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      return range;
    }
    function dispatchInput(inputType = "insertText", data = null) {
      editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType, data }));
    }
    function insertTextAtRange(range, text, inputType = "insertText", deferInput = false) {
      if (!range || !editor.contains(range.startContainer)) {
        const selection = window.getSelection();
        range = document.createRange();
        range.selectNodeContents(editor);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      range.deleteContents();
      const node = document.createTextNode(text);
      range.insertNode(node);
      const after = document.createRange();
      after.setStart(node, node.nodeValue.length);
      after.collapse(true);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(after);
      if (deferInput) setTimeout(() => dispatchInput(inputType, text), 0);
      else dispatchInput(inputType, text);
    }
    function insertChip(segment) {
      const range = pickerState.range && editor.contains(pickerState.range.startContainer) ? pickerState.range : saveCaretRange();
      range.deleteContents();
      const chip = editableChip(segment);
      range.insertNode(chip);
      // A typed space after the chip lets the writer keep going naturally.
      const spacer = document.createTextNode(" ");
      chip.parentNode.insertBefore(spacer, chip.nextSibling);
      const after = document.createRange();
      after.setStart(spacer, 1);
      after.collapse(true);
      closePicker();
      editor.focus({ preventScroll: true });
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(after);
      dispatchInput("insertText", null);
    }
    function clearPickerResults(message = "") {
      pickerResults.replaceChildren();
      if (message) pickerResults.append(el("p", "room-picker-empty", message));
      pickerSearch.removeAttribute("aria-activedescendant");
    }
    function markPickerSelected() {
      const options = [...pickerResults.querySelectorAll("[role=option]")];
      options.forEach((option, index) => {
        const on = index === pickerState.selected;
        option.classList.toggle("is-selected", on);
        option.setAttribute("aria-selected", on ? "true" : "false");
        if (on) pickerSearch.setAttribute("aria-activedescendant", option.id);
      });
    }
    function renderMentionOptions(query) {
      const q = String(query || "").trim().toLowerCase();
      pickerState.members = (state.data.members || []).filter((member) => !q || member.name.toLowerCase().includes(q) || member.personalRole?.includes(q));
      pickerState.selected = 0;
      pickerResults.replaceChildren();
      if (!pickerState.members.length) {
        pickerResults.append(el("p", "room-picker-empty", "No classmate matches that name."));
        return;
      }
      pickerState.members.forEach((member, index) => {
        const option = el("button", "room-picker-option room-picker-person");
        option.type = "button";
        option.id = `${pickerResults.id}-opt-${index}`;
        option.dataset.index = String(index);
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");
        option.append(avatar(member.name, "room-picker-avatar"));
        const copy = el("span", "room-picker-copy");
        copy.append(el("span", "room-picker-title", member.name));
        copy.append(el("span", "room-picker-meta", member.isTeacher ? "Teacher" : "Student"));
        option.append(copy);
        pickerResults.append(option);
      });
      markPickerSelected();
    }
    function renderQuoteOptions() {
      pickerState.selected = 0;
      pickerResults.replaceChildren();
      if (!pickerState.results.length) {
        pickerResults.append(el("p", "room-picker-empty", "No passages match that wording yet. Try a few more words from the text."));
        return;
      }
      pickerState.results.forEach((result, index) => {
        const option = el("button", "room-picker-option room-picker-quote");
        option.type = "button";
        option.id = `${pickerResults.id}-opt-${index}`;
        option.dataset.index = String(index);
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");
        const copy = el("span", "room-picker-copy");
        copy.append(el("span", "room-picker-title", `“${truncate(result.text, 170)}”`));
        copy.append(el("span", "room-picker-meta", [result.bookTitle, result.unitTitle, result.author].filter(Boolean).join(" · ")));
        option.append(copy);
        pickerResults.append(option);
      });
      markPickerSelected();
    }
    function selectPickerOption(index) {
      if (pickerState.kind === "mention") {
        const member = pickerState.members[index];
        if (member) insertChip({ type: "mention", accountId: member.id, label: member.name });
      } else {
        const result = pickerState.results[index];
        if (result) insertChip({ type: "quote", ...result });
      }
    }
    async function searchQuotes(query) {
      const q = query.trim();
      pickerState.query = q;
      if (pickerState.abort) pickerState.abort.abort();
      if (q.length < 2) {
        pickerState.results = [];
        clearPickerResults("Type at least 2 letters from the passage.");
        pickerFoot.textContent = "Search the complete text of every public book. Try a phrase or a few words.";
        return;
      }
      pickerState.results = [];
      pickerResults.replaceChildren(el("p", "room-picker-empty", "Searching every book…"));
      pickerFoot.textContent = "Searching the complete library…";
      const controller = new AbortController();
      pickerState.abort = controller;
      try {
        const response = await fetch(`/quote-search?q=${encodeURIComponent(q)}`, { credentials: "same-origin", signal: controller.signal });
        const data = await response.json().catch(() => ({}));
        if (controller.signal.aborted || picker.hidden) return;
        if (!response.ok || data.ok === false) throw new Error(data.error || "Quote search is unavailable right now.");
        pickerState.results = Array.isArray(data.results) ? data.results : [];
        renderQuoteOptions();
        pickerFoot.textContent = pickerState.results.length
          ? "Select a passage to insert a quote chip. It opens at the exact words."
          : "No passages matched. Try fewer or different words from the text.";
      } catch (error) {
        if (error?.name === "AbortError") return;
        clearPickerResults("Quote search is unavailable right now. Try again.");
        pickerFoot.textContent = error?.message || "Searching every book is temporarily unavailable.";
      }
    }
    function openPicker(kind, range) {
      if (openEntry) closePicker();
      pickerState.kind = kind;
      pickerState.range = range || saveCaretRange();
      pickerState.results = [];
      pickerState.members = [];
      pickerState.selected = 0;
      picker.hidden = false;
      shell.classList.add("picker-open");
      pickerLabel.textContent = kind === "quote" ? "Find a passage" : "Mention someone";
      pickerSearch.placeholder = kind === "quote" ? "Search words from any book…" : "Search your class…";
      pickerSearch.setAttribute("aria-label", kind === "quote" ? "Quote search" : "Search class members");
      pickerSearch.value = "";
      if (kind === "quote") {
        clearPickerResults("Type at least 2 letters from the passage.");
        pickerFoot.textContent = "Search the complete text of every public book. Try a phrase or a few words.";
      } else {
        renderMentionOptions("");
        pickerFoot.textContent = "Choose a classmate. Their name becomes a mention chip and they get a notification.";
      }
      openEntry = {
        shell,
        close: () => { if (!picker.hidden) closePicker(); },
      };
      state.openPickers.add(openEntry);
      pickerSearch.focus({ preventScroll: true });
    }
    function closePicker({ restoreFocus = false } = {}) {
      if (picker.hidden) return;
      picker.hidden = true;
      shell.classList.remove("picker-open");
      if (pickerState.abort) { pickerState.abort.abort(); pickerState.abort = null; }
      if (pickerState.timer) { clearTimeout(pickerState.timer); pickerState.timer = null; }
      if (openEntry) { state.openPickers.delete(openEntry); openEntry = null; }
      if (restoreFocus) {
        const range = pickerState.range && editor.contains(pickerState.range.startContainer) ? pickerState.range : null;
        editor.focus({ preventScroll: true });
        if (range) {
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        } else focusAtEnd();
      }
    }
    function editorPrecededBySpace() {
      const selection = window.getSelection();
      if (!selection?.rangeCount || !editor.contains(selection.anchorNode)) return true;
      const before = document.createRange();
      before.selectNodeContents(editor);
      before.setEnd(selection.anchorNode, selection.anchorOffset);
      const text = before.toString();
      return !text || /\s$/.test(text);
    }
    function caretAdjacentChip(direction) {
      const selection = window.getSelection();
      if (!selection?.rangeCount || !selection.isCollapsed) return null;
      const range = selection.getRangeAt(0);
      if (!editor.contains(range.startContainer)) return null;
      const container = range.startContainer;
      const offset = range.startOffset;
      if (container.nodeType === Node.TEXT_NODE) {
        const value = container.nodeValue || "";
        if (direction === "back") {
          const before = value.slice(0, offset);
          if (offset === 0) {
            let previous = container.previousSibling;
            while (previous && previous.nodeType === Node.TEXT_NODE && !previous.nodeValue) previous = previous.previousSibling;
            if (previous?.dataset?.chip) return { chip: previous, extra: null };
          } else if (/^\s+$/.test(before)) {
            const previous = container.previousSibling;
            if (previous?.dataset?.chip) return { chip: previous, extra: container };
          }
        } else {
          const after = value.slice(offset);
          if (offset === value.length) {
            let next = container.nextSibling;
            while (next && next.nodeType === Node.TEXT_NODE && !next.nodeValue) next = next.nextSibling;
            if (next?.dataset?.chip) return { chip: next, extra: null };
          } else if (/^\s+$/.test(after)) {
            const next = container.nextSibling;
            if (next?.dataset?.chip) return { chip: next, extra: container };
          }
        }
      } else if (container === editor) {
        const sibling = direction === "back" ? container.childNodes[offset - 1] : container.childNodes[offset];
        if (sibling?.dataset?.chip) return { chip: sibling, extra: null };
      }
      return null;
    }
    function removeAdjacentChip(direction) {
      const found = caretAdjacentChip(direction);
      if (!found) return false;
      const parent = found.chip.parentNode;
      if (found.extra?.nodeType === Node.TEXT_NODE) {
        if (direction === "back") found.extra.nodeValue = "";
        else found.extra.nodeValue = "";
      }
      const marker = document.createTextNode("");
      parent.insertBefore(marker, found.chip);
      found.chip.remove();
      const range = document.createRange();
      range.setStart(marker, 0);
      range.collapse(true);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      dispatchInput("deleteContentBackward", null);
      return true;
    }

    function userWantsTrigger(key) {
      if (key !== "/" && key !== "@") return false;
      if (picker.hidden === false) return false;
      return editorPrecededBySpace();
    }
    editor.addEventListener("keydown", (event) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        form.requestSubmit();
        return;
      }
      if (event.key === "Enter" && event.shiftKey) {
        event.preventDefault();
        const range = saveCaretRange();
        insertTextAtRange(range, "\n", "insertLineBreak");
        return;
      }
      if (event.key === "Backspace" || event.key === "Delete") {
        if (removeAdjacentChip(event.key === "Backspace" ? "back" : "forward")) event.preventDefault();
        return;
      }
      if ((event.key === "/" || event.key === "@") && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (userWantsTrigger(event.key)) {
          event.preventDefault();
          openPicker(event.key === "/" ? "quote" : "mention", saveCaretRange());
        }
      }
    });
    editor.addEventListener("input", () => {
      setError("");
      if (rootId) {
        const segments = serializeEditor(editor);
        if (segments.length) state.replyDrafts.set(rootId, segments);
        else state.replyDrafts.delete(rootId);
      }
    });
    editor.addEventListener("paste", (event) => {
      const text = event.clipboardData?.getData("text/plain") || "";
      event.preventDefault();
      if (!text) return;
      const range = saveCaretRange();
      insertTextAtRange(range, text.replace(/\r\n?/g, "\n"), "insertFromPaste", true);
    });
    // Toolbar mousedown must not steal the editor selection before the picker
    // records where the chip belongs.
    tools.addEventListener("mousedown", (event) => {
      if (event.target.closest("button[data-tool]")) event.preventDefault();
    });
    tools.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-tool]");
      if (!button) return;
      if (button.dataset.tool === "poll") { if (!rootId) openPollDialog(); return; }
      const range = saveCaretRange();
      openPicker(button.dataset.tool === "quote" ? "quote" : "mention", range);
    });
    pickerResults.addEventListener("click", (event) => {
      const option = event.target.closest("[role=option]");
      if (!option) return;
      selectPickerOption(Number(option.dataset.index));
    });
    // Keep the editor selection when clicking a picker option; the picker search
    // remains the keyboard focus until the chip is inserted.
    pickerResults.addEventListener("mousedown", (event) => {
      if (event.target.closest("[role=option]")) event.preventDefault();
    });
    pickerSearch.addEventListener("input", () => {
      const query = pickerSearch.value || "";
      if (pickerState.kind === "mention") {
        renderMentionOptions(query);
        pickerFoot.textContent = pickerState.members.length
          ? "Choose a classmate. Their name becomes a mention chip and they get a notification."
          : "No classmate matches that name.";
        return;
      }
      if (pickerState.timer) clearTimeout(pickerState.timer);
      pickerState.timer = setTimeout(() => {
        pickerState.timer = null;
        searchQuotes(query);
      }, 180);
    });
    pickerSearch.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closePicker({ restoreFocus: true });
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const count = pickerState.kind === "mention" ? pickerState.members.length : pickerState.results.length;
        if (!count) return;
        pickerState.selected = (pickerState.selected + (event.key === "ArrowDown" ? 1 : -1) + count) % count;
        markPickerSelected();
        pickerResults.querySelector(".is-selected")?.scrollIntoView({ block: "nearest" });
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        selectPickerOption(pickerState.selected);
        return;
      }
      if (event.key === "Tab") {
        // Let Tab move focus out; the picker closes on blur below.
        closePicker();
      }
    });
    pickerSearch.addEventListener("blur", () => {
      // A click inside the results list keeps the picker open long enough to
      // choose an option; a click elsewhere closes it.
      setTimeout(() => {
        if (!picker.hidden && !shell.contains(document.activeElement) && !pickerResults.matches(":hover")) closePicker();
      }, 100);
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submitting) return;
      const segments = serializeEditor(editor);
      if (!segments.length) {
        setError("Write something first.");
        editor.focus();
        return;
      }
      let pasteFields = {};
      try { pasteFields = window.__jollimoPasteOrigin?.read(form) || {}; } catch { pasteFields = {}; }
      const attemptKey = JSON.stringify(segments);
      const clientId = lastAttempt.key === attemptKey ? lastAttempt.clientId : newClientId();
      lastAttempt = { key: attemptKey, clientId };
      const fields = { section: state.sectionId, segments: JSON.stringify(segments), client_id: clientId };
      if (rootId) fields.parent = rootId;
      for (const [name, value] of Object.entries(pasteFields)) fields[name] = String(value ?? "");
      setError("");
      setBusy(true);
      try {
      await postForm("/room-message", fields);
        if (rootId) {
          state.openThreads.add(rootId);
          state.replyDrafts.delete(rootId);
        }
        editor.replaceChildren();
        lastAttempt = { key: "", clientId: "" };
        try { window.__jollimoPasteOrigin?.reset(form); } catch {}
        closePicker();
        setBusy(false);
        await refreshRoom();
        if (!rootId && state.mainComposer) state.mainComposer.focus();
        announce(rootId ? "Reply sent." : "Message sent.");
      } catch (error) {
        setBusy(false);
        setError(error?.message || "That message could not be sent. Your draft is still here.");
      }
    });

    const controller = {
      element: shell,
      editor,
      form,
      focus: focusAtEnd,
      clear: () => { editor.replaceChildren(); },
      getSegments: () => serializeEditor(editor),
      setSegments: (segments) => {
        editor.replaceChildren();
        for (const segment of segments || []) {
          if (segment.type === "text") editor.append(document.createTextNode(segment.text || ""));
          else editor.append(editableChip(segment));
        }
        dispatchInput("insertText", null);
      },
      showError: setError,
    };
    // Reply composers are created after the page-level paste-origin script has
    // run its initial form sweep, so initialize this form's counters now. (If
    // the script has not loaded yet, its DOMContentLoaded sweep will do it.)
    try { window.__jollimoPasteOrigin?.read(form); } catch {}
    return controller;
  }

  // ---------------------------------------------------------------------------------------------
  // POLL DIALOG
  function pollRows() { return [...pollOptionsHost.querySelectorAll(".room-option-input")]; }
  function syncPollRows() {
    const rows = pollRows();
    rows.forEach((row, index) => {
      const number = row.querySelector(".room-option-number");
      if (number) number.textContent = String(index + 1);
      let remove = row.querySelector("[data-poll-remove]");
      if (rows.length > 2) {
        if (!remove) {
          remove = el("button", "room-option-remove", "×");
          remove.type = "button";
          remove.dataset.pollRemove = "";
          remove.setAttribute("aria-label", `Remove option ${index + 1}`);
          row.append(remove);
        }
      } else if (remove) remove.remove();
    });
    if (pollAddBtn) pollAddBtn.disabled = rows.length >= 6;
  }
  function addPollOption(value = "") {
    if (pollRows().length >= 6) return;
    const row = el("label", "room-option-input");
    const number = el("span", "room-option-number", "");
    const input = el("input");
    input.name = "option";
    input.maxLength = 120;
    input.required = true;
    input.autocomplete = "off";
    input.placeholder = pollRows().length ? "Another option" : "First option";
    input.value = value;
    row.append(number, input);
    pollOptionsHost.append(row);
    syncPollRows();
    if (value === "") input.focus();
  }
  function openPollDialog() {
    if (!state.data.room.canPost || !pollDialog) return;
    pollForm.reset();
    pollError.textContent = "";
    pollOptionsHost.replaceChildren();
    addPollOption();
    addPollOption();
    const submit = pollForm.querySelector("[data-poll-submit]");
    if (submit) { submit.disabled = false; submit.textContent = "Post poll"; }
    if (typeof pollDialog.showModal === "function") pollDialog.showModal();
    else pollDialog.setAttribute("open", "");
    pollForm.querySelector('textarea[name="question"]')?.focus();
  }
  function closePollDialog() {
    if (!pollDialog) return;
    if (typeof pollDialog.close === "function") pollDialog.close();
    else pollDialog.removeAttribute("open");
  }
  if (pollOptionsHost) {
    pollAddBtn?.addEventListener("click", () => addPollOption());
    pollOptionsHost.addEventListener("click", (event) => {
      const remove = event.target.closest("[data-poll-remove]");
      if (!remove) return;
      if (pollRows().length <= 2) return;
      remove.closest(".room-option-input")?.remove();
      syncPollRows();
    });
    pollDialog?.querySelectorAll("[data-poll-close]").forEach((button) => button.addEventListener("click", closePollDialog));
    pollDialog?.addEventListener("click", (event) => { if (event.target === pollDialog) closePollDialog(); });
  }
  pollForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    pollError.textContent = "";
    const question = pollForm.querySelector('textarea[name="question"]')?.value.trim() || "";
    const options = pollRows().map((row) => row.querySelector('input[name="option"]')?.value.trim() || "").filter(Boolean);
    if (question.length < 3) { pollError.textContent = "Write the poll question first."; return; }
    if (new Set(options.map((option) => option.toLowerCase())).size < 2) { pollError.textContent = "A poll needs at least two different options."; return; }
    const submit = pollForm.querySelector("[data-poll-submit]");
    submit.disabled = true;
    submit.textContent = "Posting…";
    try {
      const pollKey = JSON.stringify({ question, options });
      if (!state.lastPollAttempt || state.lastPollAttempt.key !== pollKey) {
        state.lastPollAttempt = { key: pollKey, clientId: newClientId() };
      }
      await postForm("/room-poll", {
        section: state.sectionId,
        question,
        options: JSON.stringify(options),
        client_id: state.lastPollAttempt.clientId,
      });
      state.lastPollAttempt = null;
      closePollDialog();
      state.forceNextFeedRender = true;
      await refreshRoom();
      announce("Poll posted.");
    } catch (error) {
      pollError.textContent = error?.message || "That poll could not be posted.";
      submit.disabled = false;
      submit.textContent = "Post poll";
    }
  });

  // ---------------------------------------------------------------------------------------------
  // EVENTS
  classList?.addEventListener("click", (event) => {
    const link = event.target.closest("[data-section-link]");
    if (!link) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    switchSection(link.dataset.sectionLink);
  });
  feed?.addEventListener("click", handleFeedClick);
  feed?.addEventListener("keydown", handleFeedKeydown);
  loadMoreBtn?.addEventListener("click", loadOlder);
  document.addEventListener("pointerdown", (event) => {
    for (const entry of [...state.openPickers]) {
      if (!entry.shell.contains(event.target)) {
        try { entry.close(); } catch {}
      }
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      for (const entry of [...state.openPickers]) {
        try { entry.close(); } catch {}
      }
    }
  });
  window.addEventListener("popstate", () => {
    const section = new URLSearchParams(location.search).get("section");
    if (section && section !== state.sectionId) switchSection(section, { push: false });
    else refreshRoom();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state.sectionId) {
      const current = root.querySelector("[data-class-list] a[aria-current=page]");
      if (current) setConnection("live");
    }
  });
  document.addEventListener("compositionstart", () => { state.composing = true; });
  document.addEventListener("compositionend", () => {
    state.composing = false;
    setTimeout(flushPendingFeedRender, 0);
  });
  document.addEventListener("focusout", () => setTimeout(flushPendingFeedRender, 0));

  function openDeepLink() {
    const params = new URLSearchParams(location.search);
    const thread = params.get("thread");
    if (thread) state.openThreads.add(thread);
    const hash = location.hash.replace(/^#/, "");
    if (hash.startsWith("reply-")) {
      const replyId = hash.slice("reply-".length);
      for (const post of state.data.messages || []) {
        if ((post.replies || []).some((reply) => reply.id === replyId)) state.openThreads.add(post.id);
      }
    }
    renderAll();
    if (hash) {
      const node = document.getElementById(hash);
      if (node) {
        node.scrollIntoView({ block: "center", behavior: "instant" });
        node.classList.add("is-deep-link");
        setTimeout(() => node.classList.remove("is-deep-link"), 3600);
      }
    }
  }

  openDeepLink();
  setConnection("live");
  startEventLoop();
})();
