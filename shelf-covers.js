/* Generated shelf covers — deterministic art from the book's URL/title. */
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

  function art(seed, a, b, ink) {
    var h = hash(seed);
    var variant = h % 8;
    var h1 = (h >>> 3) % 100 / 100;
    var h2 = (h >>> 11) % 100 / 100;
    var h3 = (h >>> 19) % 100 / 100;
    var rotate = (h >>> 7) % 40 - 20;
    var parts = [];
    if (variant === 0) {
      parts.push('<g fill="none" stroke="' + ink + '" opacity=".24">');
      [60, 96, 134, 176].forEach(function (r) {
        parts.push('<circle cx="' + (150 + h1 * 40) + '" cy="210" r="' + r + '" />');
      });
      parts.push("</g>");
    } else if (variant === 1) {
      parts.push('<g stroke="' + ink + '" opacity=".22" stroke-width="' + (1 + h1 * 5) + '">');
      for (var i = 0; i < 9; i += 1) {
        parts.push('<line x1="' + (24 + i * 32 + h2 * 16) + '" y1="0" x2="' + (-50 + i * 26) + '" y2="440" />');
      }
      parts.push("</g>");
    } else if (variant === 2) {
      parts.push('<g fill="' + ink + '" opacity=".18">');
      parts.push('<polygon points="' + (40 + h1 * 60) + ',80 300,20 300,250" />');
      parts.push('<polygon points="0,250 230,180 ' + (220 + h2 * 50) + ',440 0,440" />');
      parts.push('<polygon points="' + (120 + h3 * 60) + ',130 ' + (210 + h1 * 50) + ',350 80,390" opacity=".55" />');
      parts.push("</g>");
    } else if (variant === 3) {
      parts.push('<g fill="none" stroke="' + ink + '" opacity=".28" stroke-width="1.4">');
      parts.push('<path d="M ' + (-30 + h1 * 40) + ' 330 Q 150 40 330 ' + (250 + h2 * 50) + '" />');
      parts.push('<path d="M ' + (-20 + h1 * 40) + ' 380 Q 160 100 320 ' + (310 + h2 * 40) + '" opacity=".6" />');
      parts.push('<path d="M 20 ' + (150 + h3 * 80) + ' Q 180 240 290 80" opacity=".45" />');
      parts.push("</g>");
    } else if (variant === 4) {
      parts.push('<g fill="' + ink + '">');
      for (var j = 0; j < 18; j += 1) {
        var x = 22 + (j * 67 + h) % 260;
        var y = 25 + (j * 113 + (h >>> 4)) % 390;
        parts.push('<circle cx="' + x + '" cy="' + y + '" r="' + (j % 4 === 0 ? 2.6 : 1.2) + '" opacity="' + (0.22 + (j % 3) * 0.12) + '" />');
      }
      parts.push('<line x1="80" y1="330" x2="225" y2="105" stroke="' + ink + '" opacity=".18" />');
      parts.push("</g>");
    } else if (variant === 5) {
      parts.push('<g fill="none" stroke="' + ink + '" opacity=".3" stroke-linecap="round">');
      parts.push('<path d="M 150 440 C 90 ' + (320 - h1 * 80) + ', 210 ' + (260 + h2 * 60) + ', 145 220" />');
      parts.push('<path d="M 145 330 C 60 ' + (290 - h3 * 50) + ', 230 210, 180 150" />');
      parts.push('<ellipse cx="125" cy="285" rx="34" ry="12" transform="rotate(-25 125 285)" />');
      parts.push('<ellipse cx="180" cy="205" rx="28" ry="10" transform="rotate(30 180 205)" />');
      parts.push("</g>");
    } else if (variant === 6) {
      parts.push('<g stroke="' + ink + '" opacity=".22">');
      for (var k = 0; k < 8; k += 1) parts.push('<line x1="0" y1="' + (40 + k * 52) + '" x2="300" y2="' + (-50 + k * 52) + '" />');
      for (var m = 0; m < 5; m += 1) parts.push('<line x1="' + (30 + m * 62) + '" y1="0" x2="' + (30 + m * 62) + '" y2="440" />');
      parts.push("</g>");
    } else {
      parts.push('<g><rect x="0" y="' + (260 + h1 * 60) + '" width="300" height="180" fill="' + ink + '" opacity=".14" />');
      parts.push('<path d="M 0 ' + (230 + h1 * 40) + ' Q 75 ' + (190 + h2 * 30) + ' 150 ' + (230 + h2 * 20) + ' T 300 ' + (210 + h3 * 40) + '" fill="none" stroke="' + ink + '" opacity=".4" stroke-width="1.4" />');
      parts.push('<circle cx="' + (220 + h3 * 40) + '" cy="' + (100 + h1 * 50) + '" r="' + (18 + h2 * 16) + '" fill="' + ink + '" opacity=".3" />');
      parts.push("</g>");
    }
    parts.push('<g transform="rotate(' + rotate + ' 150 220)" opacity=".12"><rect x="92" y="68" width="116" height="304" fill="none" stroke="' + ink + '" /><rect x="100" y="76" width="100" height="288" fill="none" stroke="' + ink + '" /></g>');
    return '<svg viewBox="0 0 300 440" preserveAspectRatio="xMidYMid slice" focusable="false" aria-hidden="true"><rect width="300" height="440" fill="' + a + '" /><rect width="300" height="440" fill="' + b + '" opacity=".74" />' + parts.join("") + "</svg>";
  }

  function paint() {
    document.querySelectorAll(".cover").forEach(function (cover) {
      if (cover.querySelector(".cover-art")) return;
      var card = cover.closest("a");
      var title = cover.querySelector(".cover-title");
      var seed = (card && card.getAttribute("href")) || (title && title.textContent) || "Jollimo";
      var style = getComputedStyle(cover);
      var a = style.getPropertyValue("--cover-a").trim() || "#23303a";
      var b = style.getPropertyValue("--cover-b").trim() || "#0e151a";
      var ink = style.getPropertyValue("--cover-ink").trim() || "#f4ecdd";
      var span = document.createElement("span");
      span.className = "cover-art";
      span.setAttribute("aria-hidden", "true");
      span.innerHTML = art(seed, a, b, ink);
      cover.insertBefore(span, cover.firstChild);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint);
  else paint();
})();
