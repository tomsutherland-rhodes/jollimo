// Client-reported paste-origin metadata for annotated reading and class comments.
// Only character counts and timestamps leave the browser. Clipboard text is read for its length and discarded.
(() => {
  "use strict";

  const FIELD_NAMES = [
    "paste_count",
    "paste_chars",
    "typed_after_paste_chars",
    "deleted_after_paste_chars",
    "first_paste_at",
    "last_paste_at",
    "pasted",
  ];
  const states = new WeakMap();

  function bodyField(form) {
    return form.querySelector('textarea[name="body"], input[name="body"], [data-paste-body]');
  }

  function textOf(input) {
    return "value" in input ? input.value || "" : input.textContent || "";
  }

  function sync(form, state) {
    const values = {
      paste_count: String(state.pasteCount),
      paste_chars: String(state.pasteChars),
      typed_after_paste_chars: String(state.typedAfterPaste),
      deleted_after_paste_chars: String(state.deletedAfterPaste),
      first_paste_at: state.firstPasteAt || "",
      last_paste_at: state.lastPasteAt || "",
      pasted: String(state.pasteCount),
    };
    for (const name of FIELD_NAMES) {
      let field = state.fields[name];
      if (!field) {
        field = form.querySelector(`input[type="hidden"][name="${name}"]`);
        if (!field) {
          field = document.createElement("input");
          field.type = "hidden";
          field.name = name;
          form.appendChild(field);
        }
        state.fields[name] = field;
      }
      field.value = values[name];
    }
  }

  function reset(form, state = states.get(form)) {
    if (!state) return;
    state.pasteCount = 0;
    state.pasteChars = 0;
    state.typedAfterPaste = 0;
    state.deletedAfterPaste = 0;
    state.firstPasteAt = null;
    state.lastPasteAt = null;
    state.pendingPaste = false;
    state.lastValue = textOf(state.input);
    sync(form, state);
  }

  function ensure(form) {
    if (!form) return null;
    if (states.has(form)) return states.get(form);
    const input = bodyField(form);
    if (!input) return null;
    const state = {
      input,
      fields: {},
      pasteCount: 0,
      pasteChars: 0,
      typedAfterPaste: 0,
      deletedAfterPaste: 0,
      firstPasteAt: null,
      lastPasteAt: null,
      pendingPaste: false,
      lastValue: textOf(input),
    };
    states.set(form, state);
    input.addEventListener("paste", (event) => {
      const text = event.clipboardData ? event.clipboardData.getData("text/plain") : "";
      const chars = String(text || "").length;
      if (!chars) return;
      const now = new Date().toISOString();
      state.pasteCount += 1;
      state.pasteChars += chars;
      state.firstPasteAt ||= now;
      state.lastPasteAt = now;
      state.pendingPaste = true;
      sync(form, state);
    });
    input.addEventListener("input", (event) => {
      const next = textOf(input);
      const delta = next.length - state.lastValue.length;
      const pasteInput = state.pendingPaste || event.inputType === "insertFromPaste";
      if (pasteInput) {
        if (!state.pendingPaste) {
          // Browsers that omit the paste event still expose the input type; count the inserted length.
          const now = new Date().toISOString();
          state.pasteCount += 1;
          state.pasteChars += Math.max(0, delta);
          state.firstPasteAt ||= now;
          state.lastPasteAt = now;
        }
      } else if (state.firstPasteAt) {
        if (delta > 0) state.typedAfterPaste += delta;
        else if (delta < 0) state.deletedAfterPaste += -delta;
      }
      state.pendingPaste = false;
      state.lastValue = next;
      sync(form, state);
    });
    form.addEventListener("submit", () => sync(form, state));
    form.addEventListener("reset", () => setTimeout(() => reset(form, state), 0));
    sync(form, state);
    return state;
  }

  function read(form) {
    const state = ensure(form);
    if (!state) return {};
    sync(form, state);
    return {
      paste_count: String(state.pasteCount),
      paste_chars: String(state.pasteChars),
      typed_after_paste_chars: String(state.typedAfterPaste),
      deleted_after_paste_chars: String(state.deletedAfterPaste),
      first_paste_at: state.firstPasteAt || "",
      last_paste_at: state.lastPasteAt || "",
      pasted: String(state.pasteCount),
    };
  }

  window.__jollimoPasteOrigin = { read, reset: (form) => reset(form) };

  const init = () => {
    for (const form of document.querySelectorAll("form[data-paste-origin]")) ensure(form);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
