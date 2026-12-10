// Server-rendered Atlas views. Only discovered works are sent to the client.

const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const BRAND = `<a class="atlas-brand" href="/" aria-label="Jollimo home"><svg viewBox="0 0 52 52" fill="none" aria-hidden="true"><rect x="2" y="2" width="48" height="48" rx="13" fill="#4c1d95"/><path d="M31 12v20a5 5 0 0 1-10 0" stroke="#f8f5ee" stroke-width="5" stroke-linecap="round"/><path d="M31 12h7v9l-3.5-2.6L31 21z" fill="#f8f5ee"/></svg><span>jollimo<span class="atlas-dot">.</span></span></a>`;

function shell({ title, body, mode = "", data = null, wide = false }) {
  const json = data ? JSON.stringify(data).replace(/</g, "\\u003c") : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<link rel="icon" href="/icon.svg">
<link rel="stylesheet" href="/atlas.css?v=1">
<script type="importmap">{"imports":{"three":"/vendor/three/three.module.min.js","three/addons/":"/vendor/three/addons/"}}</script>
</head>
<body class="atlas-page ${mode ? `atlas-mode-${mode}` : ""}">
<header class="atlas-bar">${BRAND}<nav><a href="/atlas">Atlas</a><a href="/home">Home</a></nav></header>
<main class="atlas-main${wide ? " is-wide" : ""}">${body}</main>
${data ? `<script type="application/json" id="atlas-data">${json}</script><script type="module" src="/atlas-3d.js?v=1"></script>` : ""}
</body>
</html>`;
}

export function atlasGalaxyView({ boxes, clearance }) {
  const stars = boxes
    .map(
      (box) => `<li class="atlas-star-card ${box.status === "active" ? "is-active" : "is-dormant"}" data-box="${esc(box.slug)}">
        <span class="atlas-star-dot" style="--star:${esc(box.color)}"></span>
        <span><strong>${esc(box.short)}</strong><small>${box.status === "active" ? (clearance ? "open" : "gateway") : "not yet open"}</small></span>
      </li>`,
    )
    .join("");
  const body = `<section class="atlas-stage" id="atlas-stage" data-mode="galaxy">
    <canvas aria-hidden="true"></canvas>
    <div class="atlas-labels" id="atlas-labels" aria-label="Atlas bodies"></div>
    <div class="atlas-hud atlas-hud-top"><p class="atlas-kicker">The Canon Atlas</p><p class="atlas-lede">Six literatures. Six gateways.</p></div>
    <div class="atlas-hud atlas-hud-bottom"><p class="atlas-hint" data-atlas-status>England has a gateway. The other systems are not yet open.</p></div>
    <button class="atlas-fs" type="button" data-atlas-fullscreen>Full screen</button>
    <ul class="atlas-system-list">${stars}</ul>
  </section>
  <div class="atlas-fallback" aria-label="Atlas systems"><h2>Six systems</h2><ul class="atlas-star-list">${stars}</ul></div>`;
  const data = {
    mode: "galaxy",
    boxes: boxes.map((box) => ({
      slug: box.slug,
      name: box.name,
      short: box.short,
      color: box.color,
      status: box.status,
      cleared: box.slug === "england" ? Boolean(clearance) : false,
    })),
  };
  return shell({ title: "The Canon Atlas", body, mode: "galaxy", data, wide: true });
}

export function atlasGatewayView({ box, work, author, progress, clearance }) {
  const eligible = progress.attention >= 300 && progress.completion >= 0.8;
  const textRead = progress.completion >= 0.8;
  const minutesLeft = Math.max(1, Math.round((300 - progress.attention) / 60));
  const status = clearance
    ? "England is open."
    : eligible
      ? "Ready to enter."
      : textRead
        ? `Text read. ${minutesLeft} minute${minutesLeft === 1 ? "" : "s"} of reading remaining.`
        : progress.attention >= 300
          ? "Five minutes read. Finish the poem."
          : progress.attention > 0
            ? "Reading in progress."
            : "Not yet open.";
  const readHref = `/book/${encodeURIComponent(work.book)}/1/`;
  const action = eligible
    ? `<form method="post" action="/atlas-clear"><input type="hidden" name="box" value="${esc(box.slug)}"><button class="atlas-act" type="submit">Enter England</button></form>`
    : `<a class="atlas-act" href="${readHref}">${textRead ? `Return to ${esc(work.title)}` : `Read ${esc(work.title)}`}</a>`;
  const body = `<article class="atlas-gateway" data-cleared="${clearance ? "1" : "0"}">
    <p class="atlas-kicker">${esc(box.short)}</p>
    <h1>${esc(box.short)}.</h1>
    <p class="atlas-gateway-lede">${esc(work.title)} is the gateway. Read it, then return here.</p>
    <div class="atlas-signal">
      <p class="atlas-kicker">Gateway</p>
      <h2>${esc(work.title)}</h2>
      <p>${esc(author.name)} · ${esc(work.year)} · ${Number(work.words).toLocaleString("en-GB")} words</p>
      <p class="atlas-signal-copy">${esc(status)}</p>
    </div>
    <div class="atlas-gateway-actions">
      ${action}
      ${clearance ? `<a class="atlas-act atlas-act-quiet" href="${readHref}">Read the poem</a>` : ""}
    </div>
    <p class="atlas-gateway-note">England opens after the whole poem and five minutes of reading. Reading is recorded in the reader, not here.</p>
    ${clearance ? "" : `<p class="atlas-gateway-check"><a href="/atlas-gateway?box=england">Check the gateway</a> after reading.</p>`}
    ${clearance ? "" : `<p class="atlas-gateway-back"><a href="/atlas">← back to the galaxy</a></p>`}
  </article>
  <script>
    document.addEventListener("visibilitychange", () => {
      const page = document.querySelector(".atlas-gateway");
      if (document.visibilityState === "visible" && page && page.dataset.cleared !== "1") location.reload();
    });
  </script>`;
  return shell({ title: `England — gateway — ${work.title}`, body, mode: "gateway" });
}

export function atlasSystemView({ box, authors, gateway, clearance }) {
  const discovered = authors.map((author) => ({
    ...author,
    works: author.works.map((work) => ({
      book: work.book,
      slug: work.book,
      title: work.title,
      year: work.year,
      words: work.words,
      form: work.form,
      radius: work.radius,
    })),
  }));
  const fallback =
    discovered.length > 0
      ? discovered
          .map(
            (author) => `<section><h3>${esc(author.name)}</h3><ul>${author.works
              .map((work) => `<li><a href="/book/${encodeURIComponent(work.book)}/1/">${esc(work.title)}</a> <span>${esc(work.year)}</span></li>`)
              .join("")}</ul></section>`,
          )
          .join("")
      : `<p>No works read yet.</p>`;
  const body = `<section class="atlas-stage atlas-system-stage" id="atlas-stage" data-mode="system">
    <canvas aria-hidden="true"></canvas>
    <div class="atlas-labels" id="atlas-labels" aria-label="Atlas bodies"></div>
    <div class="atlas-hud atlas-hud-top"><a class="atlas-back" href="/atlas">← the galaxy</a><p class="atlas-kicker">${esc(box.short)}</p><p class="atlas-lede">${discovered.length ? "Works you have read." : "No works read yet."}</p></div>
    <div class="atlas-hud atlas-hud-bottom"><p class="atlas-hint" data-atlas-status>Drag to orbit · scroll to zoom · select a moon to read</p></div>
    <button class="atlas-fs" type="button" data-atlas-fullscreen>Full screen</button>
    <aside class="atlas-panel" id="atlas-panel" hidden></aside>
  </section>
  <div class="atlas-fallback" aria-label="${esc(box.name)}"><h2>${esc(box.short)}</h2>${fallback}</div>`;
  const data = {
    mode: "system",
    box: { slug: box.slug, name: box.name, short: box.short, color: box.color },
    gateway: { book: gateway.book, title: gateway.title, year: gateway.year },
    authors: discovered.map((author) => ({
      key: author.key,
      name: author.name,
      born: author.born,
      died: author.died,
      earliest: author.earliest,
      works: author.works,
    })),
  };
  return shell({
    title: `${box.short} — The Canon Atlas`,
    body,
    mode: "system",
    data,
    wide: true,
  });
}
