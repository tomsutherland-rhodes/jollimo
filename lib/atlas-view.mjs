// Server-rendered Atlas views. Every work is visible; reading only changes light.

const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const BRAND = `<a class="atlas-brand" href="/" aria-label="Jollimo home"><svg viewBox="0 0 52 52" fill="none" aria-hidden="true"><rect x="2" y="2" width="48" height="48" rx="13" fill="#4c1d95"/><path d="M31 12v20a5 5 0 0 1-10 0" stroke="#f8f5ee" stroke-width="5" stroke-linecap="round"/><path d="M31 12h7v9l-3.5-2.6L31 21z" fill="#f8f5ee"/></svg><span>jollimo<span class="atlas-dot">.</span></span></a>`;

function shell({ title, body, mode = "", data = null, guest = false }) {
  const json = data ? JSON.stringify(data).replace(/</g, "\\u003c") : "";
  const readingLink = guest
    ? `<a href="/join">Make a pen name</a>`
    : `<a href="/home">My reading</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="jollimo-build" content="guest-atlas-2026-12-12">
<title>${esc(title)}</title>
<link rel="icon" href="/icon.svg">
<link rel="stylesheet" href="/atlas.css?v=3">
<link rel="stylesheet" href="/site-glow.css">
<noscript><style>.atlas-stage{display:none}.atlas-fallback{display:block;height:calc(100vh - 58px);overflow:auto;padding:26px 30px 70px}</style></noscript>
<script>setTimeout(function(){if(!document.body.classList.contains("atlas-ready"))document.body.classList.add("atlas-fallback-mode")},2200)</script>
<script type="importmap">{"imports":{"three":"/vendor/three/three.module.min.js","three/addons/":"/vendor/three/addons/"}}</script>
</head>
<body class="atlas-page ${mode ? `atlas-mode-${mode}` : ""}">
<header class="atlas-bar">${BRAND}<div class="atlas-tools"><a class="atlas-search" href="/search" aria-label="Search the reading room"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.6" cy="6.6" r="4.1"></circle><path d="M9.7 9.7 14 14"></path></svg><span>Search</span></a><nav class="map-switch" aria-label="Reading map">${readingLink}<a class="is-on" href="/atlas" aria-current="page">Canon Atlas</a></nav></div></header>
<main class="atlas-main">${body}</main>
${data ? `<script type="application/json" id="atlas-data">${json}</script><script type="module" src="/atlas-3d.js?v=9"></script>` : ""}
<script src="/site-global-nav.js" defer></script>
<script src="/site-glow.js" defer></script>
</body>
</html>`;
}

function starCard(box) {
  return `<li class="atlas-star-card"><a href="/atlas-system?box=${encodeURIComponent(box.slug)}">
    <span class="atlas-star-dot" style="--star:${esc(box.color)}"></span>
    <span><strong>${esc(box.short)}</strong><small>${esc(box.name)}</small></span>
  </a></li>`;
}

export function atlasGalaxyView({ boxes, guest = false }) {
  const stars = boxes.map(starCard).join("");
  const body = `<section class="atlas-stage" id="atlas-stage" data-mode="galaxy">
    <canvas aria-hidden="true"></canvas>
    <div class="atlas-labels" id="atlas-labels" aria-label="Atlas systems"></div>
    <div class="atlas-hud atlas-hud-top"><h1 class="atlas-kicker">The Canon Atlas</h1><p class="atlas-lede">${guest ? "The map is open. Make a pen name to light your own sky." : `${boxes.length} systems orbit a black hole. Reading brightens them.`}</p></div>
    <div class="atlas-hud atlas-hud-bottom"><p class="atlas-hint" data-atlas-status>${guest ? "Every book is visible. Your light starts with a pen name." : "Choose a system."}</p></div>
    ${guest ? `<a class="atlas-guest-cta" href="/join">Make a pen name <span aria-hidden="true">→</span></a>` : ""}
    <button class="atlas-fs" type="button" data-atlas-fullscreen>Full screen</button>
  </section>
  <div class="atlas-fallback" aria-label="Atlas systems">
    ${guest ? `<p class="atlas-fallback-note">The map is open. Make a pen name to light your own sky.</p><a class="atlas-guest-cta atlas-guest-cta-static" href="/join">Make a pen name <span aria-hidden="true">→</span></a>` : ""}
    <h1>${boxes.length} systems</h1><ul class="atlas-star-list">${stars}</ul>
  </div>`;
  return shell({
    title: "The Canon Atlas",
    body,
    mode: "galaxy",
    guest,
    data: { mode: "galaxy", boxes },
  });
}

export function atlasSystemView({ box, authors, light = 0.16, guest = false }) {
  const works = authors.flatMap((author) => author.works);
  const fallback = authors.length
    ? authors
        .map(
          (author) => `<section class="atlas-author-entry"><h3>${esc(author.name)}</h3><ul>${author.works
            .map((work) => `<li><a href="/book/${encodeURIComponent(work.book)}/">${esc(work.title)}</a><span>${work.year ? esc(work.year) : "undated"}</span></li>`)
            .join("")}</ul></section>`,
        )
        .join("")
    : `<p>No works in this system yet.</p>`;
  const body = `<section class="atlas-stage atlas-system-stage" id="atlas-stage" data-mode="system">
    <canvas aria-hidden="true"></canvas>
    <div class="atlas-labels" id="atlas-labels" aria-label="Authors in ${esc(box.short)}"></div>
    <div class="atlas-hud atlas-hud-top"><a class="atlas-back" href="/atlas">← the galaxy</a><h1 class="atlas-kicker">${esc(box.short)}</h1><p class="atlas-lede">${works.length} work${works.length === 1 ? "" : "s"}${box.scope ? ` · ${esc(box.scope)}` : ""}. ${guest ? "The map is open; a pen name lets you light it." : "Reading brightens the system."}</p></div>
    <div class="atlas-hud atlas-hud-bottom"><p class="atlas-hint" data-atlas-status>${guest ? "Browse freely. Make a pen name to keep your light." : "Drag to orbit · scroll to zoom · select a moon to read"}</p></div>
    ${guest ? `<a class="atlas-guest-cta" href="/join">Make a pen name <span aria-hidden="true">→</span></a>` : ""}
    <button class="atlas-fs" type="button" data-atlas-fullscreen>Full screen</button>
    <aside class="atlas-panel" id="atlas-panel" hidden></aside>
  </section>
  <div class="atlas-fallback" aria-label="${esc(box.name)}">
    ${guest ? `<p class="atlas-fallback-note">The map is open. Make a pen name to keep your light.</p><a class="atlas-guest-cta atlas-guest-cta-static" href="/join">Make a pen name <span aria-hidden="true">→</span></a>` : ""}
    <h1>${esc(box.short)}</h1>${fallback}
  </div>`;
  return shell({
    title: `${box.short} — The Canon Atlas`,
    body,
    mode: "system",
    guest,
    data: {
      mode: "system",
      box: { slug: box.slug, short: box.short, color: box.color, light },
      authors: authors.map((author) => ({
        key: author.key,
        name: author.name,
        born: author.born,
        died: author.died,
        earliest: author.earliest,
        light: author.light,
        workCount: author.workCount,
        form: author.form,
        seed: author.seed,
        works: author.works.map((work) => ({
          book: work.book,
          title: work.title,
          year: work.year,
          words: work.words,
          light: work.light,
          radius: work.radius,
          form: work.form,
          undated: work.undated,
        })),
      })),
    },
  });
}
