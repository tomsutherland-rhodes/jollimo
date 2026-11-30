// THE LOOP, IN THE PAGE, WITH NO ART.
// A signed-in pupil on a chapter that has items sees one button. Pressing it marks the first sentence in the text and
// offers three chips in a panel that follows the sentence. Choosing grades on the server, shows one sentence of feedback
// and the alternative reading, then moves to the next sentence. Nothing is scored on screen.

(() => {
  const text = document.querySelector(".text");
  if (!text || !window.fetch) return;
  const book = text.dataset.book;
  const unit = text.dataset.unit;
  if (!book || !unit) return;

  const state = { items: [], index: 0, misses: 0, running: false, firstAt: 0 };

  const panel = document.createElement("div");
  panel.className = "game-panel";
  panel.hidden = true;
  document.body.appendChild(panel);

  const button = document.createElement("button");
  button.className = "game-open";
  button.type = "button";
  button.textContent = "Play this chapter";
  button.hidden = true;
  const host = document.querySelector(".margins .row") || document.querySelector(".margins") || document.querySelector(".frame");
  if (host) host.appendChild(button);

  const clearMark = () => document.querySelectorAll(".w.gq").forEach((word) => word.classList.remove("gq"));

  const mark = (item) => {
    clearMark();
    const words = [...text.querySelectorAll(".w")];
    for (const word of words) {
      const index = Number(word.dataset.i);
      if (index >= item.from && index <= item.to) word.classList.add("gq");
    }
    const first = text.querySelector(".w.gq");
    if (first) first.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const finish = () => {
    state.running = false;
    clearMark();
    panel.hidden = true;
    button.hidden = false;
    const count = state.items.length;
    const line = document.createElement("p");
    line.className = "game-done";
    line.textContent = `That is ${count} sentence${count === 1 ? "" : "s"} noticed in ${unit}.`;
    button.after(line);
  };

  const ask = async () => {
    const item = state.items[state.index];
    mark(item);
    panel.hidden = false;
    panel.innerHTML = "";
    const chips = document.createElement("div");
    chips.className = "game-chips";
    const question = document.createElement("p");
    question.className = "game-q";
    question.textContent = "What is this sentence doing here?";
    panel.append(question, chips);
    for (const chip of item.chips) {
      const choice = document.createElement("button");
      choice.type = "button";
      choice.className = "game-chip";
      choice.textContent = chip;
      choice.addEventListener("click", () => answer(item, chip, chips));
      chips.append(choice);
    }
  };

  const answer = async (item, chip, chips) => {
    chips.querySelectorAll("button").forEach((element) => { element.disabled = true; });
    const payload = new URLSearchParams();
    payload.set("book", book);
    payload.set("unit", unit);
    payload.set("itemId", item.id);
    payload.set("chip", chip);
    payload.set("hinted", state.misses >= 2 ? "yes" : "no");
    let result = null;
    try {
      const response = await fetch("/game-answer", { method: "POST", body: payload, credentials: "same-origin" });
      if (response.ok) result = await response.json();
    } catch { /* offline: nothing is lost, the attempt is not recorded */ }
    state.misses = result && result.correct ? 0 : state.misses + 1;

    const feedback = document.createElement("p");
    feedback.className = "game-feedback";
    feedback.textContent = result ? result.feedback : "Could not reach the door. Try again in a moment.";
    panel.append(feedback);
    if (result && result.alternative) {
      const alternative = document.createElement("p");
      alternative.className = "game-alt";
      alternative.textContent = result.alternative;
      panel.append(alternative);
    }
    const next = document.createElement("button");
    next.type = "button";
    next.className = "game-next";
    next.textContent = state.index + 1 < state.items.length ? "Next sentence" : "Finish";
    next.addEventListener("click", () => {
      state.index += 1;
      if (state.index < state.items.length) ask();
      else finish();
    });
    panel.append(next);
    next.focus();
  };

  const start = async () => {
    if (state.running) return;
    let data = null;
    try {
      const response = await fetch(`/game-items?book=${encodeURIComponent(book)}&unit=${encodeURIComponent(unit)}`, { credentials: "same-origin" });
      if (response.ok) data = await response.json();
    } catch { return; }
    if (!data || !data.items || !data.items.length) { button.hidden = true; return; }
    state.items = data.items.slice().sort((a, b) => a.from - b.from);
    state.index = 0;
    state.misses = 0;
    state.running = true;
    state.firstAt = Date.now();
    button.hidden = true;
    const prompted = new URLSearchParams(location.search).get("p") || "";
    try {
      const form = new URLSearchParams();
      form.set("unit", unit);
      form.set("promptedBy", prompted);
      await fetch("/game-start", { method: "POST", body: form, credentials: "same-origin" });
    } catch { /* the session still runs; only the event is missing */ }
    ask();
  };

  button.addEventListener("click", start);

  // only show the button if this chapter has items and the pupil is signed in
  fetch(`/game-items?book=${encodeURIComponent(book)}&unit=${encodeURIComponent(unit)}`, { credentials: "same-origin" })
    .then((response) => { if (response.ok) button.hidden = false; })
    .catch(() => {});
})();
