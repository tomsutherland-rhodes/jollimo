(function () {
  "use strict";

  const path = location.pathname.replace(/\/+$/, "") || "/";
  // Public entry pages keep their own purpose-built first screen.
  if (path === "/home" || path === "/welcome" || path === "/login" || path === "/join" || path.startsWith("/steward-request")) return;
  if (document.querySelector(".site-global-nav")) return;

  const oldHeader = document.querySelector("body > header.masthead, body > header.top, body > header.atlas-bar");
  const oldGameBar = !oldHeader ? document.querySelector("main.lab > header.topbar") : null;
  const oldBrandBar = !oldHeader && !oldGameBar ? document.querySelector("main.sheet > .brand-bar") : null;
  if (!oldHeader && !oldBrandBar && !oldGameBar) return;

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/site-global-nav.css";
  document.head.appendChild(link);

  const active = /^\/games(?:\/|$)/.test(path) ? "games"
    : /^\/(?:atlas)(?:\/|$)/.test(path) ? "atlas"
    : /^\/(?:search)(?:\/|$)/.test(path) ? "search"
    : /^\/class-room(?:\/|$)/.test(path) ? "room"
    : /^\/(?:shelf|book|poets|writers)(?:\/|$)/.test(path) ? "library"
    : "reading";
  const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[char]));
  const state = { signedIn: false, account: null };

  function paint() {
    const { signedIn, account } = state;
    const links = signedIn
      ? [["Reading", "/home", "reading"], ["Class room", "/class-room", "room"], ["Reading Boost", "/games/", "games"], ["Library", "/shelf", "library"], ["Atlas", "/atlas", "atlas"], ["Search", "/search", "search"]]
      : [["Reading Boost", "/games/", "games"], ["Library", "/shelf", "library"], ["Atlas", "/atlas", "atlas"], ["Search", "/search", "search"]];
    // Atlas is a full-screen canvas with no footer. Its replaced header carries
    // the source/licence link instead.
    if (path === "/atlas" || path.startsWith("/atlas-")) links.push(["Source · AGPL-3.0-or-later", "https://github.com/tomsutherland-rhodes/jollimo", "source"]);
    const accountHtml = signedIn
      ? `<a class="site-global-account-name" href="/profile">${esc(account.penName || "My reading")}</a><a href="/logout">Sign out</a>`
      : `<a class="site-global-signin" href="/login">Sign in</a>`;
    const nav = document.createElement("header");
    nav.className = "site-global-nav";
    nav.innerHTML = `<div class="site-global-nav-inner">
      <a class="site-global-brand" href="${signedIn ? "/home" : "/welcome"}" aria-label="Jollimo">
        <span class="site-global-mark" aria-hidden="true">J</span><span>jollimo<span class="site-global-dot">.</span></span>
      </a>
      <nav class="site-global-links" aria-label="Jollimo">${links.map(([label, href, key]) => `<a href="${href}"${key === active ? ' class="is-on" aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
      <div class="site-global-account">${accountHtml}</div>
    </div>`;
    const current = document.querySelector(".site-global-nav");
    if (current) current.replaceWith(nav);
    else if (oldHeader && oldHeader.parentNode) oldHeader.replaceWith(nav);
    else if (oldGameBar && oldGameBar.parentNode) oldGameBar.replaceWith(nav);
    else {
      if (oldBrandBar && oldBrandBar.parentNode) oldBrandBar.remove();
      const main = document.querySelector("main.sheet");
      if (main) main.parentNode.insertBefore(nav, main);
      else document.body.insertBefore(nav, document.body.firstChild);
    }
  }

  paint();
  fetch("/me", { credentials: "same-origin", headers: { Accept: "application/json" } })
    .then((response) => response.ok ? response.json() : null)
    .then((data) => {
      if (!data || !data.role) return;
      state.signedIn = true;
      state.account = data;
      paint();
    })
    .catch(() => {});
})();
