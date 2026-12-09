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

  function art(seed, a, b, ink, title, author) {
    var h = hash(seed);
    var v = h % 16;
    var h1 = (h >>> 3) % 100 / 100;
    var h2 = (h >>> 11) % 100 / 100;
    var h3 = (h >>> 19) % 100 / 100;
    var accent = ["#d6a95f", "#a78bfa", "#7fb18a", "#c77d59", "#8ab0bc", "#d19bb0"][(h >>> 6) % 6];
    var rotate = (h >>> 9) % 50 - 25;
    var mark = initials(author || title);
    var p = [];

    if (v === 0) {
      p.push('<g fill="none" stroke="' + accent + '" opacity=".55">');
      for (var i = 0; i < 6; i += 1) {
        p.push('<circle cx="' + (210 + h1 * 35) + '" cy="' + (165 + h2 * 40) + '" r="' + (26 + i * 25) + '" stroke-width="' + (i === 1 ? 2 : 1) + '" />');
      }
      p.push("</g>");
    } else if (v === 1) {
      p.push('<g fill="' + ink + '" opacity=".16">');
      for (var j = 0; j < 7; j += 1) {
        p.push('<polygon points="0,' + (55 + j * 52) + ' 300,' + (-40 + j * 52 + h1 * 40) + ' 300,' + (12 + j * 52) + ' 0,' + (112 + j * 52) + '" />');
      }
      p.push("</g>");
    } else if (v === 2) {
      p.push('<g fill="none" stroke="' + ink + '" stroke-width="' + (1 + h1 * 4) + '" opacity=".3">');
      p.push('<path d="M -40 ' + (315 + h2 * 40) + ' Q 120 ' + (45 + h1 * 55) + ' 340 ' + (220 + h3 * 60) + '" />');
      p.push('<path d="M -20 ' + (375 + h2 * 20) + ' Q 145 ' + (100 + h1 * 40) + ' 330 ' + (285 + h3 * 40) + '" opacity=".55" />');
      p.push('<path d="M 30 35 Q 180 ' + (120 + h2 * 60) + ' 300 55" opacity=".45" />');
      p.push("</g>");
    } else if (v === 3) {
      p.push('<g fill="' + accent + '">');
      for (var k = 0; k < 34; k += 1) {
        var x = 12 + (k * 83 + h) % 280;
        var y = 18 + (k * 127 + (h >>> 4)) % 405;
        p.push('<circle cx="' + x + '" cy="' + y + '" r="' + (k % 7 === 0 ? 2.8 : 1.1) + '" opacity="' + (0.22 + (k % 4) * 0.1) + '" />');
      }
      p.push('<path d="M 55 330 L 110 245 L 188 280 L 232 128 L 278 95" fill="none" stroke="' + accent + '" opacity=".35" stroke-width="1" />');
      p.push("</g>");
    } else if (v === 4) {
      p.push('<g fill="none" stroke="' + accent + '" opacity=".4" stroke-linecap="round">');
      p.push('<path d="M 100 440 C 65 ' + (300 - h1 * 50) + ', 185 ' + (240 + h2 * 40) + ', 142 205" />');
      p.push('<path d="M 142 300 C 55 ' + (270 - h3 * 35) + ', 230 190, 180 120" />');
      for (var m = 0; m < 5; m += 1) {
        p.push('<ellipse cx="' + (85 + m * 30 + h1 * 20) + '" cy="' + (270 - m * 36) + '" rx="' + (14 + m * 2) + '" ry="' + (5 + m) + '" transform="rotate(' + (rotate + m * 12) + ' ' + (85 + m * 30) + ' ' + (270 - m * 36) + ')" />');
      }
      p.push("</g>");
    } else if (v === 5) {
      p.push('<g stroke="' + ink + '" opacity=".24">');
      for (var n = 0; n < 13; n += 1) p.push('<line x1="' + (n * 28 - 40) + '" y1="0" x2="' + (n * 28 - 130) + '" y2="440" />');
      for (var q = 0; q < 9; q += 1) p.push('<line x1="0" y1="' + (q * 52) + '" x2="300" y2="' + (q * 52 - 70) + '" opacity=".55" />');
      p.push("</g>");
    } else if (v === 6) {
      p.push('<g>');
      p.push('<circle cx="' + (190 + h1 * 60) + '" cy="' + (115 + h2 * 40) + '" r="' + (20 + h3 * 22) + '" fill="' + accent + '" opacity=".55" />');
      p.push('<rect x="0" y="' + (265 + h1 * 30) + '" width="300" height="175" fill="' + accent + '" opacity=".14" />');
      p.push('<path d="M 0 ' + (275 + h1 * 20) + ' Q 80 ' + (235 + h2 * 20) + ' 150 ' + (270 + h3 * 20) + ' T 300 ' + (250 + h1 * 30) + '" fill="none" stroke="' + ink + '" opacity=".38" />');
      p.push("</g>");
    } else if (v === 7) {
      p.push('<g fill="none" stroke="' + ink + '" opacity=".3" stroke-width="1.5">');
      for (var r = 0; r < 5; r += 1) {
        p.push('<path d="M ' + (40 + r * 22) + ' 400 L ' + (40 + r * 22) + ' ' + (165 + r * 20) + ' Q 150 ' + (65 + r * 18) + ' ' + (260 - r * 22) + ' ' + (165 + r * 20) + ' L ' + (260 - r * 22) + ' 400" />');
      }
      p.push("</g>");
    } else if (v === 8) {
      p.push('<g stroke="' + accent + '" opacity=".27">');
      for (var s = 0; s < 12; s += 1) p.push('<line x1="' + (s * 30) + '" y1="0" x2="' + (s * 30 - 90) + '" y2="440" />');
      for (var t = 0; t < 12; t += 1) p.push('<line x1="0" y1="' + (t * 40) + '" x2="300" y2="' + (t * 40 + 100) + '" opacity=".5" />');
      p.push("</g>");
    } else if (v === 9) {
      p.push('<g stroke="' + ink + '" opacity=".24">');
      for (var u = 0; u < 14; u += 1) {
        var angle = (u / 14) * Math.PI * 2;
        p.push('<line x1="' + (150 + Math.cos(angle) * 25) + '" y1="' + (210 + Math.sin(angle) * 25) + '" x2="' + (150 + Math.cos(angle) * 210) + '" y2="' + (210 + Math.sin(angle) * 210) + '" />');
      }
      p.push('<circle cx="150" cy="210" r="' + (32 + h1 * 18) + '" fill="' + accent + '" opacity=".28" />');
      p.push("</g>");
    } else if (v === 10) {
      p.push('<text x="' + (215 + h1 * 20) + '" y="' + (250 + h2 * 20) + '" text-anchor="middle" font-family="Georgia,serif" font-size="' + (90 + h3 * 50) + '" fill="' + ink + '" opacity=".16">' + esc(mark) + "</text>");
      p.push('<circle cx="' + (225 + h1 * 20) + '" cy="' + (205 + h2 * 20) + '" r="' + (58 + h3 * 22) + '" fill="none" stroke="' + accent + '" opacity=".45" />');
    } else if (v === 11) {
      p.push('<g fill="none" stroke="' + ink + '" opacity=".3">');
      for (var w = 0; w < 7; w += 1) {
        var yBase = 70 + w * 52;
        p.push('<path d="M 0 ' + yBase + ' C 70 ' + (yBase - 40 - h1 * 20) + ', 125 ' + (yBase + 35) + ', 175 ' + (yBase - 10) + ' S 260 ' + (yBase + 35) + ', 300 ' + (yBase - 20) + '" />');
      }
      p.push("</g>");
    } else if (v === 12) {
      p.push('<g fill="' + accent + '" opacity=".2">');
      for (var z = 0; z < 8; z += 1) {
        p.push('<rect x="' + (15 + z * 34) + '" y="' + (390 - z * 34) + '" width="' + (60 + z * 6) + '" height="' + (28 + z * 10) + '" />');
      }
      p.push("</g>");
    } else if (v === 13) {
      p.push('<g stroke="' + ink + '" opacity=".3">');
      p.push('<line x1="150" y1="20" x2="150" y2="420" />');
      p.push('<line x1="20" y1="210" x2="280" y2="210" />');
      p.push('<line x1="45" y1="60" x2="255" y2="360" opacity=".5" />');
      p.push('<line x1="255" y1="60" x2="45" y2="360" opacity=".5" />');
      p.push('<circle cx="150" cy="210" r="' + (20 + h1 * 24) + '" fill="' + accent + '" opacity=".5" />');
      p.push("</g>");
    } else if (v === 14) {
      p.push('<g fill="' + accent + '" opacity=".28">');
      for (var e = 0; e < 9; e += 1) {
        p.push('<ellipse cx="' + (125 + (e % 3) * 35 + h1 * 30) + '" cy="' + (115 + Math.floor(e / 3) * 75) + '" rx="' + (12 + h2 * 12) + '" ry="' + (28 + h3 * 22) + '" transform="rotate(' + (e * 24 + rotate) + ' ' + (125 + (e % 3) * 35) + ' ' + (115 + Math.floor(e / 3) * 75) + ')" />');
      }
      p.push("</g>");
    } else {
      p.push('<g fill="' + ink + '" opacity=".22">');
      for (var d = 0; d < 7; d += 1) {
        for (var f = 0; f < 10; f += 1) {
          p.push('<circle cx="' + (20 + f * 29 + (d % 2) * 14) + '" cy="' + (25 + d * 56) + '" r="' + (1.2 + ((d + f) % 3) * 1.3) + '" />');
        }
      }
      p.push("</g>");
    }

    // A quiet author monogram and spine give every cover an identity even
    // when two works land in the same visual family.
    p.push('<g opacity=".2" fill="' + ink + '"><text x="266" y="52" text-anchor="end" font-family="Georgia,serif" font-size="28" letter-spacing="1">' + esc(mark) + "</text></g>");
    p.push('<g transform="rotate(' + rotate + ' 150 220)" opacity=".12"><rect x="92" y="68" width="116" height="304" fill="none" stroke="' + ink + '" /><rect x="100" y="76" width="100" height="288" fill="none" stroke="' + ink + '" /></g>');
    return '<svg viewBox="0 0 300 440" preserveAspectRatio="xMidYMid slice" focusable="false" aria-hidden="true"><rect width="300" height="440" fill="' + a + '" /><rect width="300" height="440" fill="' + b + '" opacity=".74" />' + p.join("") + "</svg>";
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
      var span = document.createElement("span");
      span.className = "cover-art";
      span.setAttribute("aria-hidden", "true");
      var titleText = title && title.textContent;
      var authorText = author && author.textContent;
      if (/^(poet|author|playwright|writer)$/i.test(String(authorText || "").trim())) authorText = titleText;
      span.innerHTML = art(seed, a, b, ink, titleText, authorText);
      cover.insertBefore(span, cover.firstChild);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint);
  else paint();
})();
