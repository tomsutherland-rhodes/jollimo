/* Chapter banner: a generated literary plate, with the weekly leader's mood applied. */
(function () {
  "use strict";
  var text = document.querySelector(".text");
  var unit = document.querySelector(".unit");
  if (!text || !unit) return;
  var book = text.dataset.book || text.dataset.slug || "";
  if (!book) return;
  var chapter = text.dataset.slug || (location.pathname.split("/").pop() || "chapter-01.html");
  var title = (document.querySelector(".unit h1") || {}).textContent || "A chapter";
  var bookTitle = (document.title.split("—").pop() || "").trim() || book;
  var meta = (document.querySelector(".unit .kicker") || {}).textContent || "";
  var variants = ["midnight", "ember", "moor", "dawn", "storm", "garden"];
  var hash = 0;
  for (var i = 0; i < (book + "::" + chapter).length; i += 1) hash = (hash * 31 + (book + "::" + chapter).charCodeAt(i)) >>> 0;
  var initial = variants[hash % variants.length];

  function esc(value) {
    return String(value || "").replace(/[<>&"]/g, function (c) {
      return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c];
    });
  }

  var art = {
    midnight: '<circle cx="86" cy="34" r="2"/><circle cx="150" cy="28" r="1.4"/><circle cx="220" cy="42" r="1.8"/><path d="M0 122 L80 84 L150 110 L238 70 L330 118" opacity=".45"/><path d="M0 146 L110 112 L190 132 L280 96 L400 138" opacity=".22"/>',
    ember: '<path d="M40 130 Q90 72 140 118 T250 96 T360 132" opacity=".45"/><path d="M0 150 Q80 116 160 142 T330 120" opacity=".22"/><circle cx="280" cy="40" r="26" opacity=".12"/>',
    moor: '<path d="M0 118 Q70 84 140 106 T280 90 T400 116" opacity=".45"/><path d="M0 138 Q80 112 170 132 T340 108" opacity=".22"/><path d="M52 124 L58 98 M58 104 L68 96 M58 108 L48 98" opacity=".55"/>',
    dawn: '<circle cx="300" cy="50" r="38" opacity=".18"/><path d="M0 134 Q90 90 180 118 T360 96 T400 112" opacity=".4"/><path d="M0 154 Q110 122 220 146 T400 128" opacity=".2"/>',
    storm: '<path d="M0 96 L70 78 L120 94 L190 58 L260 88 L330 64 L400 82" opacity=".32"/><path d="M0 124 L90 104 L160 120 L240 96 L330 116" opacity=".2"/><path d="M30 40 L48 74 M92 26 L110 64 M180 42 L198 78" opacity=".4"/>',
    garden: '<path d="M0 136 Q80 96 160 120 T320 104 T400 124" opacity=".4"/><path d="M34 124 L34 92 M34 104 Q20 94 16 82 M34 104 Q48 94 52 82" opacity=".55"/><path d="M300 126 L300 98 M300 110 Q286 100 282 88 M300 110 Q314 100 318 88" opacity=".45"/>',
  };

  var banner = document.createElement("section");
  banner.className = "chapter-banner banner-" + initial;
  banner.setAttribute("data-chapter-banner", "true");
  banner.innerHTML = '<div class="cb-art" aria-hidden="true"><svg viewBox="0 0 400 160" preserveAspectRatio="none">' + (art[initial] || art.midnight) + "</svg></div>" +
    '<div class="cb-copy"><p class="cb-kicker">chapter banner</p><h2>' + esc(bookTitle) + "</h2><p class=\"cb-meta\">" + esc(meta) + "</p></div>" +
    '<p class="cb-caption"></p><a class="cb-set" hidden href="#">Set the banner <span>↗</span></a>';

  unit.parentNode.insertBefore(banner, unit);
  var caption = banner.querySelector(".cb-caption");
  var setLink = banner.querySelector(".cb-set");
  var back = location.pathname + location.search;

  function apply(variant, textValue) {
    if (variants.indexOf(variant) === -1) variant = initial;
    banner.className = "chapter-banner banner-" + variant;
    banner.querySelector(".cb-art svg").innerHTML = art[variant] || art.midnight;
    caption.textContent = textValue || "";
  }

  apply(initial, "");
  fetch("/banner-state?book=" + encodeURIComponent(book) + "&chapter=" + encodeURIComponent(chapter), { credentials: "same-origin" })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (state) {
      if (!state) return;
      apply(state.variant || initial, state.caption || "");
      if (state.isLeader) {
        setLink.hidden = false;
        setLink.href = "/banner?book=" + encodeURIComponent(book) + "&chapter=" + encodeURIComponent(chapter) + "&title=" + encodeURIComponent(title) + "&back=" + encodeURIComponent(back);
      }
    })
    .catch(function () { /* the generated banner still stands */ });
})();
