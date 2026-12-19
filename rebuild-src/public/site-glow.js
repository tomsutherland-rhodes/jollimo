(function () {
  "use strict";

  const path = location.pathname.replace(/\/+$/, "") || "/";
  const kind = path === "/" || path === "/welcome" ? "welcome"
    : path === "/home" ? "home"
    : path === "/shelf" ? "shelf"
    : path === "/search" ? "search"
    : path === "/atlas" || path.startsWith("/atlas-") ? "atlas"
    : path === "/games" ? "games"
    : path.startsWith("/games/") ? "game"
    : path.startsWith("/book/") || path.startsWith("/poets/") || path.startsWith("/writers/") ? "reader"
    : path === "/login" || path === "/join" || path.startsWith("/steward") ? "entry"
    : "app";

  document.documentElement.dataset.glowPage = kind;
  document.documentElement.classList.add("glow-on");

  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const bar = document.createElement("div");
  bar.className = "glow-scroll-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.append(bar);
  let ticking = false;
  const paintBar = () => {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = `scaleX(${scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0})`;
    ticking = false;
  };
  const queueBar = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(paintBar);
  };
  window.addEventListener("scroll", queueBar, { passive: true });
  window.addEventListener("resize", queueBar, { passive: true });
  paintBar();

  if (reduce) return;

  // A small set of surfaces get a soft, pointer-tracked light. This is purely
  // presentational; all controls keep their normal hit areas and keyboard paths.
  const spots = ".book-card, .game-card, .home-card, .home-boost, .home-hero-cover, .shelf-stat, .search-results li, .note-card";
  document.addEventListener("pointermove", (event) => {
    const target = event.target.closest && event.target.closest(spots);
    if (!target) return;
    const rect = target.getBoundingClientRect();
    target.style.setProperty("--glow-x", `${Math.round(event.clientX - rect.left)}px`);
    target.style.setProperty("--glow-y", `${Math.round(event.clientY - rect.top)}px`);
  }, { passive: true });

  // Cards and editorial sections lift in as they come into view. Content is
  // only hidden after this script has armed it, so no-JS reading still works.
  const revealTargets = [...document.querySelectorAll(
    ".book-card, .game-card, .home-card, .home-boost, .shelf-section, .search-results li, .note-card, .shelf-hero, .search-head, .reader-main, .margin-notes"
  )].filter((element) => element.getClientRects().length > 0);
  const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("glow-in");
      io.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -5% 0px", threshold: 0.04 }) : null;
  for (const element of revealTargets) {
    element.classList.add("glow-reveal");
    element.style.setProperty("--glow-delay", `${Math.min(7, revealTargets.indexOf(element) % 7) * 38}ms`);
    if (io) io.observe(element);
    else element.classList.add("glow-in");
  }
})();
