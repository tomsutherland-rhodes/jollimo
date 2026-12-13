const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[char]));

const LENS_COLORS = {
  Interpretation: "#b08a4a", Character: "#a78bfa", Narration: "#9bb0d1",
  Setting: "#d6b36a", Structure: "#8ab0bc", Imagery: "#c77d59",
  Style: "#d19bb0", Theme: "#7fb18a", Conflict: "#c96b5c", Pacing: "#b5a36a",
};
const FALLBACK = ["#b08a4a", "#9b7bd4", "#7fb18a", "#c77d59", "#8ab0bc"];

// Hand-placed for a readable nine-star composition. Percentages, not pixels.
const SPOTS = [
  [50, 30], [27, 38], [73, 38], [17, 57], [83, 56],
  [34, 72], [66, 73], [50, 85], [50, 15],
];

export function homeConstellationView(stats = {}) {
  const books = (stats.bookList || []).filter((book) => book.minutes > 0 || book.notes > 0).slice(0, SPOTS.length);
  const month = esc(stats.monthLabel || "This month");
  const minutes = Number(stats.minutes) || 0;
  const noteCount = Number(stats.notes) || 0;

  if (!books.length) {
    return `<div class="home-sky home-sky-empty"><p class="home-sky-kicker">${month}</p><h2>The sky is still dark.</h2><p>Open a book and leave one margin note. The first star appears here.</p><a href="/shelf">Find something to read →</a></div>`;
  }

  const max = Math.max(1, ...books.map((book) => (Number(book.minutes) || 0) + (Number(book.notes) || 0) * 3));
  const nodes = books.map((book, index) => {
    const [x, y] = SPOTS[index];
    const score = (Number(book.minutes) || 0) + (Number(book.notes) || 0) * 3;
    const size = 12 + Math.round((score / max) * 18);
    const color = LENS_COLORS[book.lens] || FALLBACK[index % FALLBACK.length];
    const label = `${book.title} — ${book.minutes} minutes, ${book.notes} notes, ${book.lens || "Attention"}`;
    const below = y < 25 || y > 84;
    return { x, y, size, color, book, label, below };
  });

  const svg = `<svg class="home-sky-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <ellipse cx="50" cy="50" rx="21" ry="14"></ellipse>
    <ellipse cx="50" cy="50" rx="33" ry="23"></ellipse>
    <ellipse cx="50" cy="50" rx="43" ry="31"></ellipse>
    ${nodes.map((node) => `<line x1="50" y1="50" x2="${node.x}" y2="${node.y}"></line>`).join("")}
  </svg>`;

  const html = nodes.map((node) => `<a class="home-sky-star${node.below ? " label-below" : ""}" href="/book/${esc(node.book.slug)}/1/" style="--x:${node.x}%;--y:${node.y}%;--size:${node.size}px;--star:${node.color}" aria-label="${esc(node.label)}">
    <span class="home-sky-orb"></span>
    <span class="home-sky-label"><strong>${esc(node.book.title)}</strong><em>${node.book.minutes} min · ${node.book.notes} note${node.book.notes === 1 ? "" : "s"} · ${esc(node.book.lens || "Attention")}</em></span>
  </a>`).join("");

  return `<div class="home-sky">
    <p class="home-sky-kicker">${month}</p>
    ${svg}
    <span class="home-sky-core" aria-hidden="true"></span>
    ${html}
    <div class="home-sky-hud"><span>${minutes} minutes</span><span>${books.length} book${books.length === 1 ? "" : "s"}</span><span>${noteCount} note${noteCount === 1 ? "" : "s"}</span></div>
  </div>`;
}
