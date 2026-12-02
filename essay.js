/* Long-form essay editor: word count, draft autosave, visible save state. */
(function () {
  "use strict";
  var form = document.querySelector("[data-essay-form]");
  if (!form) return;
  var area = form.querySelector('textarea[name="body"]');
  var count = form.querySelector("[data-count]");
  var status = form.querySelector("[data-save-status]");
  var prompt = form.dataset.prompt;
  var timer = 0;
  var saving = false;

  function updateCount() {
    var words = area.value.trim() ? area.value.trim().split(/\s+/).length : 0;
    count.textContent = words + (words === 1 ? " word" : " words");
  }

  function save() {
    if (saving) return;
    saving = true;
    status.textContent = "saving…";
    var body = new URLSearchParams({ prompt: prompt, body: area.value, status: "draft" });
    fetch("/essay-save", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/x-www-form-urlencoded", "x-essay-autosave": "1" },
      body: body,
    }).then(function (response) { return response.json(); }).then(function (result) {
      if (result && result.ok) status.textContent = "draft saved";
      else status.textContent = "not saved — keep writing";
    }).catch(function () {
      status.textContent = "not saved — check connection";
    }).finally(function () {
      saving = false;
    });
  }

  area.addEventListener("input", function () {
    updateCount();
    status.textContent = "unsaved";
    clearTimeout(timer);
    timer = setTimeout(save, 1400);
  });

  form.addEventListener("submit", function () {
    clearTimeout(timer);
  });

  updateCount();
})();
