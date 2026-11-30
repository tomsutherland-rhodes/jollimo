// THE THESIS-FREE LOOP, STEP 1 — rewritten small enough to reason about.
// Tap "Play this chapter". The first sentence is marked in the page. Three chips appear in a panel fixed to the foot of
// the window. Choosing one is graded on the door, which returns one sentence of feedback and the other defensible
// reading. Next moves on. Nothing is scored on screen and the poem, or the page, never reflows.

(() => {
  const text = document.querySelector(".text");
  if (!text) return;
  const book = text.dataset.book;
  const unit = text.dataset.unit;
  if (!book || !unit) return;

  const state = { items: [], at: 0, misses: 0, running: false, cached: null };

  const panel = document.createElement("div");
  panel.className = "game-panel";
  panel.hidden = true;
  document.body.appendChild(panel);

  const opener = document.createElement("button");
  opener.type = "button";
  opener.className = "game-open";
  opener.textContent = "Play this chapter";
  opener.hidden = true;
  const host = document.querySelector(".margins .row") || document.querySelector(".margins") || document.querySelector(".frame") || document.body;
  host.appendChild(opener);

  const fail = (where, error) => console.error(`jollimo game: ${where}`, error);

  const itemsUrl = () => `/game-items?book=${encodeURIComponent(book)}&unit=${encodeURIComponent(unit)}`;

  const clearMarks = () => document.querySelectorAll(".w.gq").forEach((word) => word.classList.remove("gq"));

  const markSentence = (item) => {
    clearMarks();
    const words = text.querySelectorAll(".w");
    let first = null;
    for (const word of words) {
      const index = Number(word.dataset.i);
      if (index >= item.from && index <= item.to) {
        word.classList.add("gq");
        if (!first) first = word;
      }
    }
    if (first) first.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const showDone = () => {
    state.running = false;
    clearMarks();
    panel.hidden = true;
    opener.hidden = false;
    const done = document.createElement("p");
    done.className = "game-done";
    done.textContent = `That is ${state.items.length} sentence${state.items.length === 1 ? "" : "s"} noticed in ${unit}.`;
    opener.after(done);
  };

  const drawItem = () => {
    const item = state.items[state.at];
    if (!item) { showDone(); return; }
    markSentence(item);
    panel.hidden = false;
    panel.textContent = "";
    const question = document.createElement("p");
    question.className = "game-q";
    question.textContent = "What is this sentence doing here?";
    const chips = document.createElement("div");
    chips.className = "game-chips";
    for (const chip of item.chips) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "game-chip";
      button.textContent = chip;
      button.addEventListener("click", () => grade(item, chip, chips));
      chips.appendChild(button);
    }
    panel.appendChild(question);
    panel.appendChild(chips);
  };

  const grade = async (item, chip, chips) => {
    chips.querySelectorAll("button").forEach((button) => { button.disabled = true; });
    let verdict = null;
    try {
      const form = new URLSearchParams();
      form.set("book", book);
      form.set("unit", unit);
      form.set("itemId", item.id);
      form.set("chip", chip);
      form.set("hinted", state.misses >= 2 ? "yes" : "no");
      const response = await fetch("/game-answer", { method: "POST", body: form, credentials: "same-origin" });
      if (response.ok) verdict = await response.json();
    } catch (error) { fail("grade", error); }

    state.misses = verdict && verdict.correct ? 0 : state.misses + 1;

    const feedback = document.createElement("p");
    feedback.className = "game-feedback";
    feedback.textContent = verdict ? verdict.feedback : "Could not reach the door just now. Try again in a moment.";
    panel.appendChild(feedback);
    if (verdict && verdict.alternative) {
      const alternative = document.createElement("p");
      alternative.className = "game-alt";
      alternative.textContent = verdict.alternative;
      panel.appendChild(alternative);
    }
    const next = document.createElement("button");
    next.type = "button";
    next.className = "game-next";
    next.textContent = state.at + 1 < state.items.length ? "Next sentence" : "Finish";
    next.addEventListener("click", () => {
      state.at += 1;
      if (state.at < state.items.length) drawItem();
      else showDone();
    });
    panel.appendChild(next);
    next.focus();
  };

  const play = async () => {
    if (state.running) return;
    state.running = true;
    try {
      let data = state.cached;
      if (!data) {
        const response = await fetch(itemsUrl(), { credentials: "same-origin" });
        if (!response.ok) { state.running = false; opener.hidden = false; opener.textContent = "Could not start (" + response.status + ")"; return; }
        data = await response.json();
      }
      if (!data || !Array.isArray(data.items) || data.items.length === 0) { state.running = false; opener.hidden = false; opener.textContent = "No items for this chapter"; return; }
      state.items = data.items.slice().sort((a, b) => a.from - b.from);
      state.at = 0;
      state.misses = 0;
      opener.hidden = true;
      drawItem(); // the card first; the event is bookkeeping and can travel behind it
      const prompted = new URLSearchParams(location.search).get("p") || "";
      const form = new URLSearchParams();
      form.set("unit", unit);
      form.set("promptedBy", prompted);
      fetch("/game-start", { method: "POST", body: form, credentials: "same-origin" }).catch((error) => fail("start-event", error));
    } catch (error) {
      fail("play", error);
      opener.hidden = false;
      opener.textContent = "Game error: " + (error && error.message ? error.message : error);
      state.running = false;
    }
  };

  opener.addEventListener("click", play);

  fetch(itemsUrl(), { credentials: "same-origin" })
    .then(async (response) => {
      if (!response.ok) return;
      state.cached = await response.json();
      opener.hidden = false;
    })
    .catch((error) => fail("probe", error));
})();
