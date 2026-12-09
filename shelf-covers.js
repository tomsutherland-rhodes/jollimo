/* Generated shelf covers — a typographic poetry series. */
(function () {
  "use strict";

  function hash(value) {
    var h = 2166136261;
    for (var i = 0; i < value.length; i += 1) {
      h ^= value.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function esc(value) {
    return String(value || "").replace(/[<>&"']/g, function (char) {
      return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function initials(value) {
    var words = String(value || "").replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "J";
    return (words[0].charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : "")).toUpperCase();
  }

  function ornament(seed, accent, ink) {
    var h = hash(seed + "ornament");
    var kind = h % 12;
    var x = 228 + (h >>> 4) % 20;
    var y = 112 + (h >>> 8) % 20;
    var s = 22 + (h >>> 12) % 14;
    var stroke = 'fill="none" stroke="' + accent + '" stroke-width="1.25" opacity=".72"';
    if (kind === 0) return '<circle cx="' + x + '" cy="' + y + '" r="' + s + '" ' + stroke + ' />';
    if (kind === 1) return '<circle cx="' + x + '" cy="' + y + '" r="' + (7 + h % 7) + '" fill="' + accent + '" opacity=".72" />';
    if (kind === 2) return '<path d="M ' + (x - s) + ' ' + (y + s) + ' Q ' + x + ' ' + (y - s) + ' ' + (x + s) + ' ' + (y + s) + '" ' + stroke + ' />';
    if (kind === 3) return '<g ' + stroke + '><line x1="' + (x - s) + '" y1="' + y + '" x2="' + (x + s) + '" y2="' + y + '" /><line x1="' + (x - s * .55) + '" y1="' + (y - 12) + '" x2="' + (x + s * .55) + '" y2="' + (y - 12) + '" /><line x1="' + (x - s * .55) + '" y1="' + (y + 12) + '" x2="' + (x + s * .55) + '" y2="' + (y + 12) + '" /></g>';
    if (kind === 4) return '<path d="M ' + x + ' ' + (y - s) + ' L ' + (x + s) + ' ' + y + ' L ' + x + ' ' + (y + s) + ' L ' + (x - s) + ' ' + y + ' Z" ' + stroke + ' />';
    if (kind === 5) return '<g ' + stroke + '><rect x="' + (x - 21) + '" y="' + (y - 21) + '" width="42" height="42" /><rect x="' + (x - 14) + '" y="' + (y - 14) + '" width="28" height="28" /></g>';
    if (kind === 6) return '<g ' + stroke + '><line x1="' + x + '" y1="' + (y - s) + '" x2="' + x + '" y2="' + (y + s) + '" /><line x1="' + (x - s) + '" y1="' + y + '" x2="' + (x + s) + '" y2="' + y + '" /></g>';
    if (kind === 7) return '<line x1="' + x + '" y1="' + (y - s) + '" x2="' + x + '" y2="' + (y + s) + '" ' + stroke + ' />';
    if (kind === 8) return '<path d="M ' + (x - s) + ' ' + y + ' A ' + s + ' ' + s + ' 0 0 1 ' + (x + s) + ' ' + y + ' Z" ' + stroke + ' />';
    if (kind === 9) {
      var out = '<g ' + stroke + '>';
      for (var i = -1; i <= 1; i += 1) for (var j = -1; j <= 1; j += 1) out += '<circle cx="' + (x + i * 16) + '" cy="' + (y + j * 16) + '" r="2.5" />';
      return out + '</g>';
    }
    if (kind === 10) return '<path d="M ' + (x - s * .65) + ' ' + (y - s) + ' A ' + s + ' ' + s + ' 0 1 0 ' + (x + s * .65) + ' ' + (y + s) + '" ' + stroke + ' />';
    return '<g ' + stroke + '><line x1="' + (x - s) + '" y1="' + y + '" x2="' + (x + s) + '" y2="' + y + '" /><line x1="' + x + '" y1="' + (y - s) + '" x2="' + x + '" y2="' + (y + s) + '" /><line x1="' + (x - s * .7) + '" y1="' + (y - s * .7) + '" x2="' + (x + s * .7) + '" y2="' + (y + s * .7) + '" /><line x1="' + (x + s * .7) + '" y1="' + (y - s * .7) + '" x2="' + (x - s * .7) + '" y2="' + (y + s * .7) + '" /></g>';
  }

  function art(seed, a, b, ink, title, author) {
    var h = hash(seed);
    var h1 = (h >>> 3) % 100 / 100;
    var h2 = (h >>> 11) % 100 / 100;
    var accent = ["#d6a95f", "#a78bfa", "#7fb18a", "#c77d59", "#8ab0bc", "#d19bb0"][(h >>> 6) % 6];
    var mark = initials(author || title);
    var size = 152 + Math.round(h2 * 58);
    var x = 282 - Math.round(h1 * 20);
    var y = 330 + Math.round(h2 * 28);
    var p = [];
    p.push('<rect width="300" height="440" fill="' + a + '" />');
    p.push('<path d="M 0 ' + (296 + h1 * 30) + ' L 300 ' + (218 + h2 * 36) + ' L 300 440 L 0 440 Z" fill="' + b + '" opacity=".66" />');
    p.push('<path d="M 0 ' + (296 + h1 * 30) + ' L 300 ' + (218 + h2 * 36) + '" stroke="' + ink + '" stroke-opacity=".14" />');
    p.push('<text x="' + x + '" y="' + y + '" text-anchor="end" font-family="Georgia,serif" font-size="' + size + '" letter-spacing="-8" fill="' + ink + '" fill-opacity=".085">' + esc(mark) + '</text>');
    p.push('<line x1="20" y1="70" x2="280" y2="70" stroke="' + ink + '" stroke-opacity=".2" />');
    p.push(ornament(seed, accent, ink));
    p.push('<line x1="20" y1="392" x2="280" y2="392" stroke="' + ink + '" stroke-opacity=".2" />');
    return '<svg viewBox="0 0 300 440" preserveAspectRatio="xMidYMid slice" focusable="false" aria-hidden="true">' + p.join("") + "</svg>";
  }

  function paint() {
    document.querySelectorAll(".cover").forEach(function (cover) {
      if (cover.querySelector(".cover-art")) return;
      var card = cover.closest("a");
      var title = cover.querySelector(".cover-title");
      var author = cover.querySelector(".cover-author");
      var seed = (card && card.getAttribute("href")) || (title && title.textContent) || "Jollimo";
      var style = getComputedStyle(cover);
      var a = style.getPropertyValue("--cover-a").trim() || "#23303a";
      var b = style.getPropertyValue("--cover-b").trim() || "#0e151a";
      var ink = style.getPropertyValue("--cover-ink").trim() || "#f4ecdd";
      var titleText = title && title.textContent;
      var authorText = author && author.textContent;
      if (/^(poet|author|playwright|writer)$/i.test(String(authorText || "").trim())) authorText = titleText;
      var span = document.createElement("span");
      span.className = "cover-art";
      span.setAttribute("aria-hidden", "true");
      span.innerHTML = art(seed, a, b, ink, titleText, authorText);
      cover.insertBefore(span, cover.firstChild);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint);
  else paint();
})();
