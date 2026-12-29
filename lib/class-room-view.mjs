// Server shell for the class room. The initial snapshot is embedded as JSON and
// the live client renders messages as DOM nodes (never as user HTML).

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export function classRoomPage({ initial, account }) {
  const room = initial?.room;
  const title = room?.section?.name || "Class room";
  return `<div class="room-page" data-room-page>
  <div class="room-shell">
    <aside class="room-rail" aria-label="Classes and navigation">
      <a class="room-brand" href="/shelf" aria-label="Jollimo reading shelf">
        <span class="room-brand-mark" aria-hidden="true">J</span>
        <span><strong>Class room</strong><small>Jollimo</small></span>
      </a>
      <p class="room-rail-kicker">Your classes</p>
      <nav class="room-class-list" data-class-list aria-label="Class rooms"></nav>
      <div class="room-rail-rule" aria-hidden="true"></div>
      <nav class="room-rail-links" aria-label="Jollimo">
        <a href="/shelf">Read a book</a>
        <a href="${account?.role === "teacher" ? "/console" : "/home"}">${account?.role === "teacher" ? "Console" : "My reading"}</a>
        <a href="/messages">Private messages</a>
      </nav>
    </aside>
    <section class="room-main" aria-label="Class room">
      <header class="room-head">
        <div class="room-head-copy">
          <p class="room-eyebrow">Class room</p>
          <h1 data-room-title>${esc(title)}</h1>
          <p class="room-sub" data-room-sub>Loading the room…</p>
        </div>
        <div class="room-head-state">
          <span class="room-live" data-connection><i aria-hidden="true"></i><span>Connecting</span></span>
        </div>
      </header>
      <div class="room-banner" data-room-banner role="status" hidden></div>
      <div class="room-feed" data-feed aria-live="polite" aria-label="Posts in this class room">
        <div class="room-loading">
          <p class="room-loading-kicker">Opening the room</p>
          <h2>One class. One conversation.</h2>
          <p>Ask a question, share a thought, quote any passage, or start a poll.</p>
        </div>
      </div>
      <button type="button" class="room-load-more" data-load-more hidden>Load earlier posts</button>
      <div class="room-composer-host" data-main-composer></div>
    </section>
    <aside class="room-people" aria-label="People and writing help">
      <section class="room-people-card" aria-labelledby="room-people-title">
        <div class="room-people-head">
          <div>
            <p class="room-rail-kicker">In this room</p>
            <h2 id="room-people-title">Class members</h2>
          </div>
          <span class="room-count" data-member-count>—</span>
        </div>
        <ul class="room-member-list" data-members></ul>
      </section>
      <section class="room-people-card room-help" aria-labelledby="room-help-title">
        <p class="room-rail-kicker">Writing in the room</p>
        <h2 id="room-help-title">Smart chips</h2>
        <p><kbd>/</kbd> <span><strong>Quote any book.</strong> Search every passage in the library. The quote becomes an inline chip.</span></p>
        <p><kbd>@</kbd> <span><strong>Call someone in.</strong> Pick a classmate. They get a notification.</span></p>
        <p class="room-help-note">Enter sends. Shift + Enter starts a new line.</p>
      </section>
    </aside>
  </div>
  <dialog class="room-dialog" data-poll-dialog aria-labelledby="room-poll-title">
    <form method="dialog" class="room-dialog-card" data-poll-form novalidate>
      <div class="room-dialog-head">
        <div>
          <p class="room-eyebrow">New poll</p>
          <h2 id="room-poll-title">Ask the class</h2>
        </div>
        <button type="button" class="room-icon-btn" data-poll-close aria-label="Close poll creator">×</button>
      </div>
      <label class="room-field"><span>Question</span><textarea name="question" rows="3" maxlength="300" required placeholder="Which passage should we open with?"></textarea></label>
      <fieldset class="room-poll-options-edit">
        <legend>Options <small>2–6 · one vote each · you can change your vote</small></legend>
        <div data-poll-options>
          <label class="room-option-input"><span class="room-option-number">1</span><input name="option" maxlength="120" required autocomplete="off" placeholder="First option"></label>
          <label class="room-option-input"><span class="room-option-number">2</span><input name="option" maxlength="120" required autocomplete="off" placeholder="Second option"></label>
        </div>
        <button type="button" class="room-text-btn" data-poll-add>+ Add option</button>
      </fieldset>
      <p class="room-dialog-error" data-poll-error role="alert"></p>
      <div class="room-dialog-actions">
        <button type="button" class="room-btn room-btn-quiet" data-poll-close>Cancel</button>
        <button type="submit" class="room-btn room-btn-primary" data-poll-submit>Post poll</button>
      </div>
    </form>
  </dialog>
  <div class="room-sr-status" data-room-status aria-live="polite" role="status"></div>
  <noscript><p class="room-noscript">The class room needs JavaScript to send messages and receive live updates.</p></noscript>
  <script type="application/json" id="room-boot">${safeJson(initial)}</script>
  <script src="/class-room-client.js" defer></script>
</div>`;
}

export function classRoomUnavailable({ account }) {
  const teacher = account?.role === "teacher";
  return `<div class="room-page room-page-empty">
    <section class="room-empty-card">
      <p class="room-eyebrow">Class room</p>
      <h1>No class room yet.</h1>
      <p class="room-sub">${teacher ? "Create a Club in the console and its class room opens automatically." : "Your club lead has not added you to a class yet. When they do, your room appears here."}</p>
      <p class="room-empty-actions"><a class="room-btn room-btn-primary" href="${teacher ? "/console" : "/home"}">${teacher ? "Open the console" : "Go to my reading"}</a><a class="room-btn room-btn-quiet" href="/shelf">Browse the shelf</a></p>
    </section>
  </div>`;
}
