// THE CLASS WALL AND THE BOOK'S ROOM.
// A note can be shared with the class; the room is a conversation about this book. Pen names only. The teacher can
// remove anything, and removal is soft, so nothing disappears without a trace.
(() => {
  const text = document.querySelector(".text");
  if (!text || !window.fetch) return;
  const book = text.dataset.book || text.dataset.slug;
  if (!book) return;

  const panel = document.createElement("section");
  panel.className = "social";
  panel.innerHTML =
    '<div class="social-tabs">' +
    '<button class="tab on" data-tab="wall">Class wall</button>' +
    '<button class="tab" data-tab="chat">Chat about this book</button>' +
    "</div>" +
    '<div class="social-body" data-body></div>';
  const host = document.querySelector(".unit") || document.querySelector(".frame") || document.body;
  host.appendChild(panel);

  const body = panel.querySelector("[data-body]");
  const tabs = Array.from(panel.querySelectorAll(".tab"));
  let mode = "wall";
  let timer = null;

  const esc = (value) =>
    String(value).replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));

  const when = (iso) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  const renderWall = async () => {
    const response = await fetch("/wall?book=" + encodeURIComponent(book), { credentials: "same-origin" });
    if (!response.ok) {
      body.innerHTML = "<p class='small'>Sign in to see your class's notes.</p>";
      return;
    }
    const data = await response.json();
    const current = text.dataset.unit || "";
    const notes = (data.notes || []).filter((note) => !note.unit || note.unit === current);

    // clear anything placed before, then put each note under its own line
    document.querySelectorAll(".line-note").forEach((el) => el.remove());
    const byParagraph = new Map();
    for (const note of notes) {
      let anchor = null;
      const at = Number(note.to);
      if (Number.isFinite(at)) anchor = text.querySelector('.w[data-i="' + at + '"]');
      if (!anchor) continue;
      const paragraph = anchor.closest("p") || anchor.parentElement;
      if (!paragraph) continue;
      const key = paragraph;
      const list = byParagraph.get(key) || [];
      list.push(note);
      byParagraph.set(key, list);
    }

    for (const [paragraph, list] of byParagraph) {
      const holder = document.createElement("div");
      holder.className = "line-notes";
      for (const note of list) {
        const block = document.createElement("div");
        block.className = "line-note";
        block.innerHTML =
          '<p class="q">“' + esc(note.quote) + '”</p>' +
          '<p class="b">' + esc(note.body) + '</p>' +
          '<p class="by">' + esc(note.penName) + " · " + esc(note.tag) + " · " + esc(when(note.created)) + "</p>";
        holder.appendChild(block);
      }
      paragraph.after(holder);
    }

    const placed = document.querySelectorAll(".line-note").length;
    body.innerHTML = placed
      ? "<p class='small'>" + placed + " shared note" + (placed === 1 ? "" : "s") + " marked beside the line" + (placed === 1 ? "" : "s") + " in this text.</p>"
      : "<p class='small'>Nothing shared on this text yet. When someone shares a note, it appears beside its line.</p>";
  };

  const renderChat = async () => {
    const response = await fetch("/chat?book=" + encodeURIComponent(book), { credentials: "same-origin" });
    if (!response.ok) {
      body.innerHTML = "<p class='small'>Sign in to join the room.</p>";
      return;
    }
    const data = await response.json();
    const messages = data.messages || [];
    const log = messages
      .map(
        (message) =>
          '<p class="chat-line"><span class="who">' + esc(message.penName) + "</span> " +
          esc(message.body) + ' <span class="when">' + esc(when(message.created)) + "</span></p>",
      )
      .join("");
    body.innerHTML =
      '<div class="chat-log">' + (log || "<p class='small'>No messages yet. Say something about the book.</p>") + "</div>" +
      '<form class="chat-form"><input name="body" maxlength="280" placeholder="Write a message about this book" autocomplete="off"><button class="act" type="submit">Send</button></form>';

    const form = body.querySelector(".chat-form");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const input = form.querySelector("input");
      const value = input.value.trim();
      if (!value) return;
      const payload = new URLSearchParams();
      payload.set("book", book);
      payload.set("body", value);
      await fetch("/chat", { method: "POST", body: payload, credentials: "same-origin" });
      input.value = "";
      await renderChat();
    });
    const chatLog = body.querySelector(".chat-log");
    if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
  };

  const show = async () => {
    clearInterval(timer);
    if (mode === "wall") {
      await renderWall();
      timer = setInterval(renderWall, 15000);
    } else {
      await renderChat();
      timer = setInterval(renderChat, 7000);
    }
  };

  tabs.forEach((tab) =>
    tab.addEventListener("click", () => {
      tabs.forEach((other) => other.classList.toggle("on", other === tab));
      mode = tab.dataset.tab;
      show();
    }),
  );

  show();
})();
