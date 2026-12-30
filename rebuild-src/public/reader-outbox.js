/* Local-first annotation outbox.
   A note is written to IndexedDB before the network is touched, then sent
   quietly. /note is already an upsert by account + anchor, so replaying a
   request after a lost response cannot create a second note. */
(function () {
  "use strict";
  if (window.__JollimoOutbox) return;

  var DB_NAME = "jollimo-note-outbox";
  var STORE = "notes";
  var listeners = new Set();
  var flushing = null;
  var started = false;
  var retryTimer = 0;
  var retryStep = 0;
  var RETRY_DELAYS = [5000, 15000, 60000, 300000];
  var owner = "";
  var ownerRole = "";
  var BEAT_BATCH_SIZE = 120;
  try { owner = window.localStorage.getItem("jollimo.outbox.owner") || ""; } catch (error) {}
  try { ownerRole = window.localStorage.getItem("jollimo.outbox.ownerRole") || ""; } catch (error) {}

  function newId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "note-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  }

  function openDb() {
    if (!window.indexedDB) return Promise.reject(new Error("This browser has no local storage database."));
    return new Promise(function (resolve, reject) {
      var request = window.indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = function () {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || new Error("Could not open the local outbox.")); };
    });
  }

  function records() {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
        request.onsuccess = function () {
          // Drafts belong to the account that wrote them. Never show another
          // account's draft after a switch, and never attach an ownerless
          // legacy draft to whoever happens to be signed in now.
          resolve((request.result || []).filter(function (item) { return item && item.owner === owner; }).slice().sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); }));
        };
        request.onerror = function () { reject(request.error || new Error("Could not read the local outbox.")); };
      });
    });
  }

  function putRecord(record) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(record);
        tx.oncomplete = function () { resolve(record); };
        tx.onerror = function () { reject(tx.error || new Error("Could not save the local outbox.")); };
        tx.onabort = function () { reject(tx.error || new Error("Could not save the local outbox.")); };
      });
    });
  }

  function removeRecord(id) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error("Could not remove the local outbox entry.")); };
        tx.onabort = function () { reject(tx.error || new Error("Could not remove the local outbox entry.")); };
      });
    });
  }

  function clearAll() {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).clear();
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error("Could not clear the local outbox.")); };
        tx.onabort = function () { reject(tx.error || new Error("Could not clear the local outbox.")); };
      });
    });
  }

  function announce(type, record) {
    var detail = { type: type, record: record, serverId: record && record.serverId };
    listeners.forEach(function (listener) {
      try { listener(detail); } catch (error) { /* One broken listener must not stop the queue. */ }
    });
    try { window.dispatchEvent(new CustomEvent("jollimo:outbox", { detail: detail })); } catch (error) {}
  }

  function payloadText(payload) {
    if (typeof payload === "string") return payload;
    if (payload && typeof payload.toString === "function" && payload.constructor === URLSearchParams) return payload.toString();
    var form = new URLSearchParams();
    Object.keys(payload || {}).forEach(function (key) { form.set(key, String(payload[key] == null ? "" : payload[key])); });
    return form.toString();
  }

  async function enqueueNote(payload) {
    var record = {
      id: newId(),
      kind: "note",
      body: payloadText(payload),
      createdAt: Date.now(),
      owner: owner,
      status: "pending",
      attempts: 0,
      lastError: "",
    };
    await putRecord(record);
    announce("queued", record);
    resetRetry();
    flush();
    return record;
  }

  async function enqueueBeat(beat) {
    if (!owner || ownerRole !== "pupil") return null;
    var record = {
      id: newId(),
      kind: "beat",
      body: JSON.stringify(beat || {}),
      createdAt: Date.parse((beat && beat.at) || "") || Date.now(),
      owner: owner,
      status: "pending",
      attempts: 0,
      lastError: "",
    };
    await putRecord(record);
    resetRetry();
    flush();
    return record;
  }

  async function fetchNote(body) {
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller ? window.setTimeout(function () { controller.abort(); }, 8000) : 0;
    try {
      return await fetch("/note", {
        method: "POST",
        body: body,
        credentials: "same-origin",
        keepalive: true,
        signal: controller ? controller.signal : undefined,
      });
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  async function drainNotes() {
    // Notes are allowed for signed-in teachers too; only beats are pupil-only.
    if (!owner) return false;
    var items = (await records()).filter(function (item) { return item && item.kind === "note" && item.status === "pending"; });
    for (var index = 0; index < items.length; index += 1) {
      var item = items[index];
      if (!item.owner || item.owner !== owner) {
        item.lastError = "This draft belongs to a different account";
        await putRecord(item);
        announce("pending", item);
        continue;
      }
      announce("attempt", item);
      var response = null;
      var data = {};
      try {
        response = await fetchNote(item.body);
        data = await response.json().catch(function () { return {}; });
      } catch (error) {
        item.attempts = (item.attempts || 0) + 1;
        item.lastError = "Waiting for a connection";
        await putRecord(item);
        announce("pending", item);
        return true;
      }
      if (response.ok && data && data.id) {
        await removeRecord(item.id);
        announce("synced", Object.assign({}, item, { serverId: data.id, syncedAt: Date.now() }));
        continue;
      }
      item.attempts = (item.attempts || 0) + 1;
      item.lastError = (data && data.error) || ("Save failed (" + response.status + ")");
      if (response.status === 401) {
        item.lastError = "Sign in to sync";
        await putRecord(item);
        announce("pending", item);
        return false;
      }
      if (response.status === 429 || response.status >= 500) {
        await putRecord(item);
        announce("pending", item);
        return true;
      }
      item.status = "failed";
      await putRecord(item);
      announce("failed", item);
    }
    return false;
  }

  async function drainBeats() {
    if (!owner || ownerRole !== "pupil") return false;
    var items = (await records()).filter(function (item) {
      return item && item.kind === "beat" && item.status === "pending" && item.owner === owner;
    });
    if (!items.length) return false;
    var batch = items.slice(0, BEAT_BATCH_SIZE);
    var beats = [];
    for (var index = 0; index < batch.length; index += 1) {
      try {
        beats.push(Object.assign({}, JSON.parse(batch[index].body), { id: batch[index].id }));
      } catch (error) {
        batch[index].status = "failed";
        batch[index].lastError = "Local reading beat is unreadable";
        await putRecord(batch[index]);
      }
    }
    if (!beats.length) return false;

    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller ? window.setTimeout(function () { controller.abort(); }, 30000) : 0;
    var response = null;
    var data = {};
    try {
      response = await fetch("/beat-offline", {
        method: "POST",
        body: new URLSearchParams({ batch: JSON.stringify(beats) }),
        credentials: "same-origin",
        keepalive: true,
        signal: controller ? controller.signal : undefined,
      });
      data = await response.json().catch(function () { return {}; });
    } catch (error) {
      for (var failed = 0; failed < batch.length; failed += 1) batch[failed].lastError = "Waiting for a connection";
      return true;
    } finally {
      if (timer) window.clearTimeout(timer);
    }
    if (!response.ok) {
      if (response.status === 401) return false;
      if (response.status === 429 || response.status >= 500 || response.status === 404 || response.status === 405) return true;
      for (var rejected = 0; rejected < batch.length; rejected += 1) {
        batch[rejected].status = "failed";
        batch[rejected].lastError = (data && data.error) || ("Offline reading failed (" + response.status + ")");
        await putRecord(batch[rejected]);
      }
      return false;
    }

    var results = Array.isArray(data.results) ? data.results : [];
    var confirmed = new Set();
    for (var i = 0; i < results.length; i += 1) if (results[i] && results[i].id) confirmed.add(String(results[i].id));
    var retryable = false;
    for (var j = 0; j < batch.length; j += 1) {
      if (confirmed.has(batch[j].id)) {
        await removeRecord(batch[j].id);
      } else {
        batch[j].lastError = "Waiting for the server to confirm this reading";
        await putRecord(batch[j]);
        retryable = true;
      }
    }
    return retryable || items.length > batch.length;
  }

  async function drain() {
    var notesRetry = await drainNotes();
    var beatsRetry = await drainBeats();
    return notesRetry || beatsRetry;
  }

  function resetRetry() {
    if (retryTimer) window.clearTimeout(retryTimer);
    retryTimer = 0;
    retryStep = 0;
  }

  function scheduleRetry() {
    if (retryTimer) return;
    var delay = RETRY_DELAYS[Math.min(retryStep, RETRY_DELAYS.length - 1)];
    retryStep += 1;
    retryTimer = window.setTimeout(function () { retryTimer = 0; flush(); }, delay);
  }

  function flush() {
    if (flushing) return flushing;
    flushing = (async function () {
      var retryable = false;
      try {
        if (navigator.locks && typeof navigator.locks.request === "function") {
          retryable = await navigator.locks.request("jollimo-note-outbox", drain);
        } else {
          retryable = await drain();
        }
      } catch (error) {
        retryable = true;
      } finally {
        flushing = null;
      }
      if (retryable) scheduleRetry();
      else resetRetry();
    })();
    return flushing;
  }

  function start() {
    if (started) return;
    started = true;
    window.addEventListener("online", function () { resetRetry(); flush(); });
    window.addEventListener("focus", flush);
    window.addEventListener("pageshow", function () { resetRetry(); flush(); });
    document.addEventListener("click", function (event) {
      var link = event.target && event.target.closest ? event.target.closest('a[href="/logout"]') : null;
      if (!link) return;
      event.preventDefault();
      clearAll().catch(function () {}).then(function () {
        owner = "";
        ownerRole = "";
        try {
          window.localStorage.removeItem("jollimo.outbox.owner");
          window.localStorage.removeItem("jollimo.outbox.ownerRole");
        } catch (error) {}
        window.location.assign(link.href);
      });
    }, true);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") { resetRetry(); flush(); } });
    flush();
  }

  window.__JollimoOutbox = {
    start: start,
    flush: flush,
    records: records,
    enqueueNote: enqueueNote,
    enqueueBeat: enqueueBeat,
    removeRecord: removeRecord,
    clear: clearAll,
    setOwner: function (value, role) {
      var next = String(value || "");
      var nextRole = String(role || "");
      if (next === owner && nextRole === ownerRole) return;
      owner = next;
      ownerRole = nextRole;
      try {
        window.localStorage.setItem("jollimo.outbox.owner", owner);
        window.localStorage.setItem("jollimo.outbox.ownerRole", ownerRole);
      } catch (error) {}
      resetRetry();
      flush();
    },
    clearOwner: function () {
      owner = "";
      ownerRole = "";
      try {
        window.localStorage.removeItem("jollimo.outbox.owner");
        window.localStorage.removeItem("jollimo.outbox.ownerRole");
      } catch (error) {}
    },
    subscribe: function (listener) { listeners.add(listener); return function () { listeners.delete(listener); }; },
  };
})();
