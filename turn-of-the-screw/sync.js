// SYNC — the reading page tells the door what is being read, and where.
//
// It reports three things and nothing else: which book and unit is open, which block of it is on screen, and how long it
// has been visible. A note's text is posted only if the pupil is signed in and has chosen to keep it in the door.
//
// If there is no session, every call fails quietly and the page works exactly as before — local notes, no reporting.

(() => {
  const text = document.querySelector(".text");
  if (!text) return;

  const book = text.dataset.book || document.location.pathname.split("/")[1] || "";
  const unit = text.dataset.unit || document.title;
  const paragraphs = Array.from(text.querySelectorAll("p"));
  if (!book || !paragraphs.length) return;

  const endpoint = (path) => `${location.origin}/api/${path}`;

  // which paragraph is on screen: the first one whose bottom is below the top edge
  function currentLeaf() {
    let index = 0;
    for (const [i, p] of paragraphs.entries()) {
      const rect = p.getBoundingClientRect();
      if (rect.bottom > 80) { index = i; break; }
    }
    return index;
  }

  const wordsOf = (leaf) => (paragraphs[leaf]?.textContent || "").trim().split(/\s+/).filter(Boolean).length;

  let visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
  let stopped = false;

  async function beat() {
    if (stopped || !visibleSince) return;
    const elapsed = (Date.now() - visibleSince) / 1000;
    visibleSince = Date.now();
    if (elapsed < 1) return;
    const leaf = currentLeaf();
    try {
      const response = await fetch(endpoint("beat"), {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ book, unit, leaf: String(leaf), elapsed: String(elapsed), words: String(wordsOf(leaf)) }),
      });
      if (response.status === 401) stopped = true; // no session: stop asking
      await response.text();
    } catch {
      stopped = true;
    }
  }

  // a beat every five seconds, and one whenever the page is hidden
  setInterval(beat, 5000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { beat(); visibleSince = 0; }
    else visibleSince = Date.now();
  });

  // the local note box, if this page has one, also tells the door that a note exists
  const noteForm = document.querySelector(".notebox");
  if (noteForm) {
    new MutationObserver(() => {
      // the existing notes.js saves locally; this only records that the unit has a note, never its text
      const status = document.querySelector("#note-status");
      if (status && /Kept/i.test(status.textContent || "")) {
        fetch(endpoint("note"), {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ book, unit, quote: "", body: "(kept on the device)", from: "0", to: "0" }),
        }).catch(() => {});
      }
    }).observe(noteForm, { childList: true, subtree: true, characterData: true });
  }
})();
