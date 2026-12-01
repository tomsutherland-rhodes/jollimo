// THE FIELD, ON THE PAGE.
//
// A shared note is a comment on a line. This renders the visible field beside its paragraph, with the lead marked in words
// only, hidden comments behind one show-all control, and a vote that must be earned: the voter puts the note in their own
// words first, and a downvote needs a reason about the reading, not the reader.
(() => {
  const text = document.querySelector(".text");
  if (!text || !window.fetch) return;
  const book = text.dataset.book || text.dataset.slug;
  if (!book) return;

  const panel = document.createElement("section");
  panel.className = "social";
  panel.innerHTML =
    '<div class="social-tabs">' +
    '<button class="tab on" data-tab="wall">Class notes</button>' +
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

  const button = (label, value, comment) =>
    '<button class="vote-btn" data-vote="' + value + '" data-note="' + esc(comment.id) + '">' + label + "</button>";

  const voteForm = (comment, value) =>
    '<form class="vote-form" data-note="' + esc(comment.id) + '" data-value="' + value + '">' +
    '<label class="vf-label">Put this note in your own words first</label>' +
    '<textarea name="restatement" rows="2" maxlength="400" placeholder="They are saying that…"></textarea>' +
    (value === -1
      ? '<label class="vf-label">Why does it not belong?</label>' +
        '<select name="reason"><option value="off">off the passage</option><option value="misread">misreads the line</option><option value="hostile">attacks a person, not a reading</option></select>'
      : "") +
    '<div class="vf-row"><button class="act small" type="submit">' + (value === 1 ? "This helps" : "This does not belong") + "</button>" +
    '<button class="ghost small" type="button" data-cancel>cancel</button>' +
    '<span class="vf-error" role="alert"></span></div>' +
    "</form>";

  const commentBlock = (comment, field) => {
    const block = document.createElement("div");
    block.className = "line-note" + (comment.lead ? " lead" : "");
    block.innerHTML =
      (comment.lead ? '<p class="lead-badge">Most useful on this line</p>' : "") +
      '<p class="q">“' + esc(comment.quote) + '”</p>' +
      '<p class="b">' + esc(comment.body) + '</p>' +
      '<p class="by">' + esc(comment.penName) + " · " + esc(comment.tag) + " · " + esc(when(comment.created)) + "</p>" +
      (field.voting
        ? '<div class="vote-row">' + button("Helps", 1, comment) + button("Doesn&#39;t belong", -1, comment) +
          (comment.myVote ? '<span class="voted">you voted ' + (comment.myVote === 1 ? "helps" : "does not belong") + "</span>" : "") +
          "</div>"
        : "");
    block.querySelectorAll(".vote-btn").forEach((voteButton) => {
      voteButton.addEventListener("click", () => {
        const existing = block.querySelector(".vote-form");
        if (existing) existing.remove();
        const holder = document.createElement("div");
        holder.innerHTML = voteForm(comment, Number(voteButton.dataset.vote));
        const form = holder.firstElementChild;
        block.appendChild(form);
        form.querySelector("textarea").focus();
        form.querySelector("[data-cancel]").addEventListener("click", () => form.remove());
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const error = form.querySelector(".vf-error");
          const restatement = form.querySelector("textarea").value.trim();
          const reason = form.querySelector("select") ? form.querySelector("select").value : "";
          const response = await fetch("/vote", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ note: comment.id, value: String(value), restatement, reason }),
          });
          const answer = await response.json().catch(() => ({}));
          if (!answer.ok) {
            error.textContent = answer.error || "That vote was not counted.";
            return;
          }
          form.remove();
          await renderField();
        });
      });
    });
    return block;
  };

  const renderField = async () => {
    const chapter = text.dataset.chapter || "";
    const unit = text.dataset.unit || "";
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
    let shown = 0;
    let hidden = 0;

    for (const group of groups) {
      const paragraph =
        text.querySelector('p[data-p="' + group.paragraph + '"]') ||
        (group.visible[0] && text.querySelector('.w[data-i="' + group.visible[0].from + '"]')?.closest("p"));
      if (!paragraph) continue;
      const holder = document.createElement("div");
      holder.className = "line-notes";
      for (const comment of group.visible) {
        holder.appendChild(commentBlock(comment, group));
        shown += 1;
      }
      if (group.hidden.length) {
        const details = document.createElement("details");
        details.className = "field-hidden";
        const summary = document.createElement("summary");
        summary.textContent = "show all (" + group.hidden.length + " more)";
        details.appendChild(summary);
        for (const comment of group.hidden) {
          details.appendChild(commentBlock(comment, group));
          hidden += 1;
        }
        holder.appendChild(details);
      }
      paragraph.after(holder);
    }

    const note = document.createElement("p");
    note.className = "small field-done";
    note.textContent = shown
      ? shown + " note" + (shown === 1 ? "" : "s") + " in the field" + (hidden ? " · " + hidden + " behind show-all" : "") + "."
      : "Nothing shared on this text yet. When someone shares a note, it appears beside its line.";
    body.innerHTML = "";
    body.appendChild(note);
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
      await renderField();
      timer = setInterval(renderField, 20000);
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
