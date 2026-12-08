/* Mini covers for author / collection work lists. */
(function () {
  "use strict";
  var colors = ["#3a3350", "#4a2334", "#3f5734", "#4b3a2a", "#2c4354"];
  function hash(value) {
    var h = 2166136261;
    for (var i = 0; i < value.length; i += 1) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  }
  function svg(seed) {
    var h = hash(seed || "work");
    var variant = h % 5;
    var a = colors[variant];
    var b = colors[(variant + 2) % colors.length];
    var ink = "#f4ecdc";
    var marks = "";
    if (variant === 0) marks = '<circle cx="32" cy="38" r="20" fill="none" stroke="' + ink + '" opacity=".35"/><circle cx="32" cy="38" r="29" fill="none" stroke="' + ink + '" opacity=".2"/>';
    else if (variant === 1) marks = '<path d="M0 50 L64 20 M0 62 L64 32" stroke="' + ink + '" opacity=".28"/><path d="M0 74 L64 44" stroke="' + ink + '" opacity=".16"/>';
    else if (variant === 2) marks = '<polygon points="0,0 64,28 64,76 0,58" fill="' + ink + '" opacity=".14"/><circle cx="48" cy="23" r="7" fill="' + ink + '" opacity=".3"/>';
    else if (variant === 3) marks = '<path d="M8 74 C 18 26, 46 50, 57 12" fill="none" stroke="' + ink + '" opacity=".32"/><ellipse cx="25" cy="47" rx="10" ry="4" transform="rotate(-24 25 47)" fill="' + ink + '" opacity=".22"/>';
    else marks = '<path d="M0 54 Q 26 38 64 54" fill="none" stroke="' + ink + '" opacity=".28"/><rect x="0" y="61" width="64" height="15" fill="' + ink + '" opacity=".12"/>';
    return '<svg viewBox="0 0 64 84" aria-hidden="true" focusable="false"><rect width="64" height="84" fill="' + a + '"/><rect width="64" height="84" fill="' + b + '" opacity=".55"/>' + marks + '<rect x="5" y="5" width="54" height="74" fill="none" stroke="' + ink + '" opacity=".24"/></svg>';
  }
  function paint() {
    document.querySelectorAll(".collection-list li").forEach(function (li) {
      var link = li.querySelector("a");
      if (!link || link.querySelector(".mini-cover")) return;
      var title = link.querySelector("span");
      var wrap = document.createElement("span");
      wrap.className = "mini-cover";
      wrap.setAttribute("aria-hidden", "true");
      wrap.innerHTML = svg(link.getAttribute("href") || (title && title.textContent) || "work");
      link.insertBefore(wrap, link.firstChild);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint);
  else paint();
})();
