/* Discourse editor: word count, working-note autosave, explicit done state. */
(function () {
  "use strict";
  var form = document.querySelector("[data-discourse-form]");
  if (!form) return;
  var area = form.querySelector('textarea[name="body"]');
  var count = form.querySelector("[data-count]");
  var status = form.querySelector("[data-save-status]");
  var prompt = form.dataset.prompt;
  var timer = 0;
  var saving = false;

  function currentStatus() {
    return form.dataset.status === "done" ? "done" : "working";
  }

  function updateCount() {
    var words = area.value.trim() ? area.value.trim().split(/\s+/).length : 0;
    count.textContent = words + (words === 1 ? " word" : " words");
  }

  function save() {
    if (saving) return;
    saving = true;
    status.textContent = "saving…";
    fetch("/discourse-save", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/x-www-form-urlencoded", "x-discourse-autosave": "1" },
      body: new URLSearchParams({ prompt: prompt, body: area.value, status: currentStatus() }),
    }).then(function (response) { return response.json(); }).then(function (result) {
      if (result && result.ok) {
        form.dataset.status = result.status;
        status.textContent = result.status === "done" ? "done · saved" : "not done · saved";
      } else {
        status.textContent = "not saved — keep writing";
      }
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
