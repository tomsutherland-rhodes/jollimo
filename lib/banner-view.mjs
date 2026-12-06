// THE CHAPTER BANNER DESK — only the week's leader can change the mood.
// The six moods are curated; an automatic screener checks the short caption before it is saved.

const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const MOODS = [
  { key: "midnight", label: "Midnight", note: "ink blue, quiet stars" },
  { key: "ember", label: "Ember", note: "burgundy and low fire" },
  { key: "moor", label: "Moor", note: "moss, mist, distance" },
  { key: "dawn", label: "Dawn", note: "rose light, new page" },
  { key: "storm", label: "Storm", note: "slate, rain, pressure" },
  { key: "garden", label: "Garden", note: "sage and open air" },
];

export function bannerPage({ book, chapter, title, current, isLeader, leaderName, error = "", notice = "", back = "/" }) {
  const moods = MOODS.map((mood) => `<label class="banner-choice banner-${mood.key}">
    <input type="radio" name="variant" value="${mood.key}"${current.variant === mood.key ? " checked" : ""}>
    <span class="banner-choice-art" aria-hidden="true"><i></i></span>
    <span class="banner-choice-copy"><strong>${esc(mood.label)}</strong><span>${esc(mood.note)}</span></span>
  </label>`).join("");

  if (!isLeader) {
    return `  <main class="banner-desk">
    <p class="rep-kicker">chapter banner</p>
    <h1>This week’s room belongs to ${esc(leaderName || "another reader")}.</h1>
    <p class="lede">Only the reader at the top of this week’s room can set the banner. Read, annotate, and the room may be yours next week.</p>
    <a class="pill" href="${esc(back)}">Back to the chapter</a>
  </main>`;
  }

  return `  <main class="banner-desk">
    <header class="banner-desk-head"><a href="${esc(back)}">← the chapter</a><span>leader’s desk</span></header>
    <p class="rep-kicker">chapter banner · ${esc(book)}</p>
    <h1>Set the mood for<br><em>${esc(title || chapter)}</em>.</h1>
    <p class="lede">You are this week’s leader. Choose a mood and leave a short caption. An automatic screener reads the caption before it is published. Nothing is graded.</p>
    ${error ? `<p class="banner-error" role="alert">${esc(error)}</p>` : ""}
    ${notice ? `<p class="banner-notice">${esc(notice)}</p>` : ""}
    <form method="post" action="/banner-set" class="banner-form">
      <input type="hidden" name="book" value="${esc(book)}">
      <input type="hidden" name="chapter" value="${esc(chapter)}">
      <input type="hidden" name="title" value="${esc(title)}">
      <input type="hidden" name="back" value="${esc(back)}">
      <fieldset class="banner-moods"><legend>the mood</legend>${moods}</fieldset>
      <label class="door-field banner-caption"><span>A short caption (optional)</span><input name="caption" maxlength="90" value="${esc(current.caption || "")}" placeholder="for the ones who read by moonlight"></label>
      <div class="banner-submit"><button class="act" type="submit">Set the banner</button><span>The caption is screened before it reaches the room.</span></div>
    </form>
  </main>`;
}
