// THE DOOR — PAGES.

//

// Server-rendered, no client framework. The reading page is the one place with script, and it does three things: credit

// active seconds while the page is visible, offer an anchored note, and nothing else.



import { CONSOLE_DESK_CSS } from "./console-desk.mjs";
import { CATALOGUE } from "./catalogue.mjs";
import { pasteCueHtml } from "./paste-origin.mjs";

const LIBRARY = {
  works: CATALOGUE.length,
  authors: new Set(CATALOGUE.map((work) => work.author)).size,
  units: CATALOGUE.reduce((sum, work) => sum + (work.units?.length || 0), 0),
  rooms: 3,
};

export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");



export const notice = (text, kind = "") =>

  `<section class="card ${kind}"><p>${esc(text)}</p></section>`;



export function loginView(error, { insecure }) {

  return `

  <header class="head">

    <p class="k">the door</p>

    <h1>Six digits, and a password.</h1>

    <p class="lede">We do not ask for your name, your email or your number from school. Your club lead gives you the Club code and your six digits.</p>

  </header>

  ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}

  <form class="card form" method="post" action="login">

    <label>Your six digits<input name="code" inputmode="numeric" autocomplete="username" pattern="[0-9]{5,6}" maxlength="6" required></label>

    <label>Password<input name="password" type="password" autocomplete="current-password" required></label>

    <button class="act" type="submit">Sign in</button>

  </form>

  <p class="small">First time here? Ask your club lead for a joining token. Then tap <a href="enrol">Enrol</a>.

  Are you a club lead? <a href="/login?as=lead">Sign in with your own account.</a></p>

  ${insecure ? `<p class="small warn">Local development: cookies are not marked Secure on plain http.</p>` : ""}
  <script>
    // PEN-WORDS: a suggestion, not a list of permitted names — any name of theirs will do instead
    document.addEventListener("click", (event) => {
      const link = event.target.closest("[data-suggest-pen]");
      if (!link) return;
      event.preventDefault();
      const first = ["Unquiet", "Guttering", "Salt", "Iron", "Pale", "Winter", "Second", "Late", "Quiet", "Grey", "Feral", "Candle"];
      const second = ["Lamp", "Watchman", "Harbour", "Ink", "Fog", "Fen", "Cartographer", "Bell", "Compass", "Margin", "Lantern", "Signal"];
      const pick = (list) => list[Math.floor(Math.random() * list.length)];
      const field = link.closest("form").querySelector('input[name="penName"]');
      if (field) field.value = pick(first) + " " + pick(second);
    });
  </script>`;

}



export function enrolView(error) {

  return `

  <header class="head">

    <p class="k">enrolment</p>

    <h1>A token from your club lead, once.</h1>

    <p class="lede">The token works one time only. It expires after thirty minutes. Then you will have your own six digits and a password.</p>

  </header>

  ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}

  <form class="card form" method="post" action="enrol">

    <label>Token<input name="token" maxlength="6" required style="text-transform:uppercase" autocomplete="off"></label>

    <label>Choose six digits<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>

    <label>Choose a password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>


    <button class="act" type="submit">Enrol</button>

  </form>

  <p class="small">Use at least eight characters. You do not need capital letters or symbols. A short phrase is easy to remember.</p>`;

}



export const heldView = () => `

  <header class="head"><p class="k">second device</p><h1>This device is held.</h1></header>

  ${notice("Your account is open on another device. Your code is correct. Your other device still works. Ask your club lead to release this device.")}`;



export function readView(unit, leaf, data, state, units) {

  const total = data.blocks.length;

  const pct = Math.round((state.gained / state.required) * 100);

  return `

  <header class="head read">

    <p class="k">reading · ${esc(unit)} · <a href="profile" style="color:inherit">your reading</a> · <a href="/shelf" style="color:inherit">the books</a></p>

    <h1>${esc(unit)}</h1>

    <p class="lede">${state.cleared} of ${total} blocks finished · ${pct}% of this part · about ${Math.ceil(state.remaining / 60)} minutes left</p>

    <p class="bar"><span style="width:${pct}%"></span></p>

  </header>

  <article class="leaf" data-unit="${esc(unit)}" data-leaf="${leaf}">

    <p class="k">block ${leaf + 1} of ${total}</p>

    <p>${esc(data.blocks[leaf])}</p>

  </article>

  <nav class="pager">

    ${leaf > 0 ? `<a href="read?unit=${encodeURIComponent(unit)}&leaf=${leaf - 1}">← previous</a>` : "<span></span>"}

    ${leaf < total - 1 ? `<a href="read?unit=${encodeURIComponent(unit)}&leaf=${leaf + 1}">next block →</a>` : `<a href="read?unit=${encodeURIComponent(units[units.indexOf(unit) + 1] || unit)}&leaf=0">next chapter →</a>`}

  </nav>

  <form class="card form note" id="note">

    <label>What do you notice? Write one or two sentences.<textarea name="body" rows="3" maxlength="400" required></textarea></label>

    <label>Copy a few words from the text above<input name="quote" placeholder="for example: the first five words" required></label>

    <input type="hidden" name="unit" value="${esc(unit)}">

    <button class="act" type="submit">Keep it</button>

    <p class="small" id="note-status"></p>

  </form>

  <script src="/engaged-time.js"></script>

  <script>

  (() => {

    const article = document.querySelector(".leaf");

    const unit = article.dataset.unit, leaf = Number(article.dataset.leaf);

    const Engaged = window.JollimoEngagedTime;

    let engagement = null;

    const send = async () => {

      if (!engagement) return;

      const sample = engagement.take();

      if (sample.activeMs < 1000) return;

      const activeMs = Math.min(sample.activeMs, Engaged.MAX_CREDIT_MS);

      const elapsed = Math.round(activeMs) / 1000;

      const beatId = window.crypto && typeof window.crypto.randomUUID === "function"
        ? window.crypto.randomUUID()
        : "beat-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);

      try {

        await fetch("/api/beat", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, keepalive: true,

          body: new URLSearchParams({
            unit, leaf: String(leaf), elapsed: String(elapsed), beat_v2: "1",
            active_ms: String(Math.round(activeMs)), activity_age_ms: String(Math.round(sample.activityAgeMs)), beat_id: beatId,
          }) });

      } catch {}

    };

    if (Engaged) {
      engagement = Engaged.startReader({ surface: article.closest("main") || document.body, onInterrupt: () => { void send(); } });
      setInterval(send, Engaged.HEARTBEAT_INTERVAL_MS);
    }

    document.querySelector("#note").addEventListener("submit", async (event) => {

      event.preventDefault();

      const form = event.target;

      const data = new URLSearchParams(new FormData(form));

      const status = document.querySelector("#note-status");

      const response = await fetch("/api/note", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: data });

      const payload = await response.json();

      status.textContent = payload.ok ? "Kept. It counts as the anchored note for this block." : (payload.error || "That did not work.");

      if (payload.ok) form.reset();

    });

  })();

  </script>`;

}



export function consoleViewLegacy(rows, held = 0, context = {}) {

  const sections = context.sections || [];

  const chosen = context.chosen || null;

  const switcher = sections.length

    ? `<nav class="sections">${sections

        .map(

          (section) =>

            `<a class="pill${chosen && section.id === chosen.id ? " on" : ""}" href="/console?section=${esc(section.id)}">${esc(section.name)}</a>`,

        )

        .join("")}<a class="pill link" href="/tokens${chosen ? `?section=${esc(chosen.id)}` : ""}">make invitations →</a></nav>`

    : `<nav class="sections"><span class="pill">no Club yet</span></nav>`;



  if (!sections.length) {

    return `

  <header class="head"><p class="k">console · club lead</p><h1>Let's make your first Club.</h1>

  <p class="lede">A Club is a set of readers. After you make it, you can give each reader a slip. This page then shows what they read.</p></header>

  ${newSectionCard()}`;

  }

  const classCode = context.classCode || "";

  if (classCode) {

    return `

  <header class="head"><p class="k">console · club lead</p><h1>Is the Club reading?</h1>

  <p class="lede">You see codes only. The list that connects codes to names stays on your computer. Nothing here is a grade.</p></header>

  <section class="card class-code">

    <p class="k">the Club code — read it to the Club</p>

    <p class="code-value">${esc(classCode)}</p>

    <p class="small">Readers go to jollimo.com/login. They choose “Join a Club for the first time”. They type this code, then their six digits, then a password. The list that connects numbers to names stays with you, offline.</p>

  </section>

  ${consoleBody(rows, held, context)}`;

  }

  return consoleBody(rows, held, context);

}



function consoleBody(rows, held = 0, context = {}) {

  const chosen = context.chosen || null;

  const sections = context.sections || [];

  const switcher = sections.length

    ? `<nav class="sections">${sections

        .map(

          (section) =>

            `<a class="pill${chosen && section.id === chosen.id ? " on" : ""}" href="/console?section=${esc(section.id)}">${esc(section.name)}</a>`,

        )

        .join("")}<a class="pill link" href="/tokens${chosen ? `?section=${esc(chosen.id)}` : ""}">make invitations →</a></nav>`

    : `<nav class="sections"><span class="pill">no Club yet</span></nav>`;



  const counts = rows.reduce((acc, r) => {

    const key = r.current?.state || "not started";

    acc[key] = (acc[key] || 0) + 1;

    return acc;

  }, {});

  const order = ["reading", "needs a note", "complete", "not started"];

  const strip = order.filter((k) => counts[k]).map((k) => `<span class="pill ${k.replace(/\s+/g, "-")}">${counts[k]} ${k}</span>`).join("");

  const worst = [...rows].sort((a, b) => (a.current?.pos ?? 0) - (b.current?.pos ?? 0));

  return `

  <header class="head console">

    <p class="k">console · club lead</p>

    <h1>Is the Club reading?</h1>

    <p class="lede">You see codes only. The list that connects codes to names stays on your computer. Nothing here is a grade.</p>

    ${switcher}

    <p class="strip">${strip || "<span class='pill'>no readers yet</span>"}<a class="pill link" href="/social">social board →</a><a class="pill link" href="/telemetry">telemetry →</a><a class="pill link" href="/export.csv${chosen ? `?section=${esc(chosen.id)}` : ""}">weekly reading CSV →</a></p>

    ${held ? `<p class="strip"><span class="pill">${held} device${held === 1 ? "" : "s"} held</span><span class="small">Release the held device beside the reader it belongs to. Nobody is thrown out.</span></p>` : ""}

  </header>

  <table class="grid">

    <thead><tr><th>code</th><th>reading now</th><th>progress</th><th>time left</th><th>notes</th><th>last seen</th></tr></thead>

    <tbody>

    ${worst.map((r) => `

      <tr class="${r.flags.length ? "flag" : ""}">

        <td><a class="reader-link" href="/reader-record?id=${esc(r.id)}">${esc(r.code)}${r.penName ? `<span class="pen">${esc(r.penName)}</span>` : ""}</a></td>

        <td>${esc(r.current?.state || "not started")}${r.current ? ` · ${esc(r.current.unit)}` : ""}</td>

        <td class="pos"><span style="width:${Math.round((r.current?.pos || 0) * 100)}%"></span></td>

        <td>${r.minutes > 0 ? r.minutes + " min" : "—"}</td>

        <td>${r.notes}</td>

        <td>${r.at ? esc(r.at.slice(11, 16)) : "—"}</td>

      </tr>`).join("")}

    </tbody>

  </table>

  <p class="small">A flag means a reader has cleared a part's blocks but has not anchored a note — the reading gate, not a punishment.</p>`;

}



export function readerView(code, units, notes, shelf = [], readerId = "") {

  return `

  <header class="head">

    <p class="k">reader ${esc(code)}</p>

    <h1>What this reader has done.</h1>

    <p class="lede">Capture, not judgement: states, blocks cleared, and what they said about the lines.</p>

  </header>

  <table class="grid">

    <thead><tr><th>part</th><th>state</th><th>blocks</th><th>minutes left</th></tr></thead>

    <tbody>

    ${units.map((s) => `<tr><td>${esc(s.unit)}</td><td>${esc(s.state)}</td><td>${s.cleared}/${s.leaves}</td><td>${Math.ceil(s.remaining / 60)}</td></tr>`).join("")}

    </tbody>

  </table>

  ${shelf.length ? `<h2 class="k">books read on the shelf</h2>

  <table class="grid shelf-books">

    <thead><tr><th>text</th><th>parts opened</th><th>progress</th><th>minutes</th></tr></thead>

    <tbody>

    ${shelf.map((book) => `<tr><td>${esc(book.title)}</td><td>${book.chapters}</td><td>${Math.round(book.progress * 100)}%</td><td>${book.minutes}</td></tr>`).join("")}

    </tbody>

  </table>` : ""}

    <section class="card danger">
    <h2 class="k">approve this reader's deletion request</h2>
    <p class="small">This records your approval only. The operator executes the deletion after a reader has asked. You cannot undo the operator's action.</p>
    <form method="post" action="delete-reading" class="form tight">
      <input type="hidden" name="account" value="${esc(readerId)}">
<label class="check"><input type="checkbox" name="confirm" value="yes" required> Yes, approve deleting ${esc(code)}'s account and all its data</label>
      <button class="act danger" type="submit">Approve for operator</button>
    </form>
  </section>
<h2 class="k">notes and the lines they are on</h2>

  ${notes.length ? notes.map((n) => `<blockquote class="note"><p class="q">“${esc(n.quote)}”</p><p>${esc(n.body)}</p><p class="small">${esc(n.tag)}${n.where ? ` · ${esc(n.where)}` : ""}</p></blockquote>`).join("") : "<p class='small'>No notes yet.</p>"}`;

}





/** The steward still needs "one action, forty slips": generate the whole section at once, print once. */

export function tokensView({ sections, chosen, issued, existing }) {

  const live = (existing || []).filter((token) => !token.used_at);

  return `

  <header class="head">

    <p class="k">enrolment · ${esc(chosen ? chosen.name : "no section")}</p>

    <h1>${issued.length ? "Hand one invitation to each reader." : "Issue the section's tokens."}</h1>

    <p class="lede">Each code works once and expires in 36 hours. The reader then chooses their own six digits and password.</p>

  </header>

  ${sections.length > 1 ? `<nav class="sections">${sections.map((section) => `<a class="pill${chosen && section.id === chosen.id ? " on" : ""}" href="/tokens?section=${esc(section.id)}">${esc(section.name)}</a>`).join("")}</nav>` : ""}

  ${issued.length ? `<section class="card"><h2 class="k">just issued</h2><ul class="codes">${issued.map((code) => `<li>${esc(code)}</li>`).join("")}</ul><p class="small">Write these on slips, or show them once on the projector. They are not stored in readable form — this is the only time they are shown.</p></section>` : ""}

  <form class="card form" method="post" action="tokens${chosen ? `?section=${esc(chosen.id)}` : ""}">

    <label>How many readers?<input name="count" type="number" min="1" max="60" value="10" required></label>

    <button class="act" type="submit">Generate</button>

  </form>

  <p class="small">${live.length} unused token${live.length === 1 ? "" : "s"} in this section. ${(existing || []).length - live.length} already used.</p>

  <p class="small"><a href="/console">← back to the console</a></p>`;

}





/** ONE FRONT DOOR. Two doors on one page: a student, a steward; sign in or make an account; both explained in a line. */

// One paper page. Readers first; club leads are a secondary, clearly labelled path.
export function frontView(error, { insecure, mode = "pupil", pane, operator2fa = false } = {}) {
  const isTeacher = mode === "teacher";
  const isJoin = pane === "join";
  const isSignup = mode === "signup" || pane === "signup";
  const isCode = pane === "code";
  const notice = insecure ? `<p class="login-note">Local development: cookies are not marked Secure on plain http.</p>` : "";
  const errorBlock = error ? `<p class="login-error" role="alert">${esc(error)}</p>` : "";
  const brand = `<a class="lockup login-brand" href="/welcome"><span class="login-mark">J</span><span>jollimo<span class="login-dot">.</span></span></a>`;
  const foot = `<p class="login-foot">Jollimo is a not-for-profit reading project. No ads, no feed, nothing for sale.</p>`;

  const shell = (intro, panel) => `<style>
    html:has(#login-room) { background: #f3ede1 !important; }
    html[data-theme] body:has(#login-room) {
      --paper:#f3ede1;--paper-2:#fbf7ee;--ink:#232019;--ink-soft:#3b342b;--muted:#6b6256;--faint:#8f8373;
      --rule:rgba(35,32,25,.15);--rule-strong:rgba(35,32,25,.28);--brass:#82541f;--plum:#5b3a6e;
      background:radial-gradient(1000px 600px at 8% -10%,rgba(154,106,47,.10),transparent 60%),var(--paper) !important;
      color:var(--ink) !important;color-scheme:light;
    }
    html[data-theme] body:has(#login-room) .doorfoot { background:#e9dfd0 !important;border-top:1px solid rgba(35,32,25,.15);color:#6b6256 !important; }
    html[data-theme] body:has(#login-room) .doorfoot a { color:#5b3a6e !important; }
    html[data-theme] body:has(#login-room) .doorfoot-legal { color:#6b6256 !important; }
    html[data-theme] body:has(#login-room) .sheet { max-width:none;padding:0 28px 40px; }
    #login-room{display:grid;grid-template-columns:minmax(0,.86fr) minmax(340px,1.14fr);gap:clamp(38px,7vw,90px);align-items:start;padding:clamp(34px,7vh,76px) 0 38px;border-top:1px solid rgba(35,32,25,.15);margin-top:24px}
    .login-brand{display:inline-flex;align-items:center;gap:10px;font:600 18px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:-.02em;color:#232019;text-decoration:none}
    .login-mark{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:linear-gradient(145deg,#7b5591,#4d2d61);color:#f8f1e6;font:italic 16px/1 Georgia,serif;box-shadow:inset 0 1px 0 rgba(255,255,255,.24)}
    .login-dot{color:#82541f}
    .login-intro{padding-top:42px}
    .login-kicker{margin:0 0 14px;color:#82541f;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase}
    .login-intro h1{margin:0 0 18px;color:#232019;font:400 clamp(44px,5.6vw,76px)/.91 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;letter-spacing:-.05em}
    .login-intro h1 em{font-style:italic;color:#5b3a6e}
    .login-lede{max-width:390px;margin:0;color:#6b6256;font:17px/1.55 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif}
    .login-points{list-style:none;margin:28px 0 0;padding:20px 0 0;border-top:1px solid rgba(35,32,25,.15);display:grid;gap:12px;max-width:360px}
    .login-points li{display:grid;grid-template-columns:18px 1fr;gap:9px;color:#6b6256;font:11px/1.5 "Segoe UI",system-ui,sans-serif}
    .login-points b{color:#82541f;font-weight:650}
    .login-card{padding:clamp(24px,4vw,38px);background:#fbf7ee;border:1px solid rgba(35,32,25,.16);box-shadow:0 24px 50px -36px rgba(48,35,23,.45)}
    .login-card .login-kicker{margin-bottom:9px}
    .login-card h2{margin:0 0 9px;color:#232019;font:400 clamp(30px,3.7vw,44px)/1 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;letter-spacing:-.035em}
    .login-card .login-sub{max-width:390px;margin:0 0 22px;color:#6b6256;font:14px/1.55 "Segoe UI",system-ui,sans-serif}
    .login-field{display:block;margin:0 0 16px}
    .login-field span{display:block;margin-bottom:6px;color:#3b342b;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase}
    .login-field em{display:block;margin-top:5px;color:#6b6256;font:11px/1.45 "Segoe UI",system-ui,sans-serif;font-style:normal}
    .login-field input{width:100%;border:1px solid rgba(35,32,25,.25);border-radius:0;background:#fffdf8;color:#232019;padding:12px 13px;font:16px/1.3 "Segoe UI",system-ui,sans-serif;outline:none}
    html[data-theme] body:has(#login-room) .login-field input { background:#fffdf8 !important; color:#232019 !important; border:1px solid rgba(35,32,25,.25) !important; -webkit-text-fill-color:#232019; }
    html[data-theme] body:has(#login-room) .login-field input::placeholder { color:#a49a8a !important; opacity:1; }
    html[data-theme] body:has(#login-room) .login-field input:focus { border-color:#5b3a6e !important; box-shadow:0 0 0 2px rgba(91,58,110,.13); }
    html[data-theme] body:has(#login-room) .login-field input:-webkit-autofill { -webkit-text-fill-color:#232019; box-shadow:0 0 0 100px #fffdf8 inset; }
    html[data-theme] body:has(#login-room) .reading-score,
    html[data-theme] body:has(#login-room) .notif-wrap,
    html[data-theme] body:has(#login-room) .notif-bell { display:none !important; }
    .login-field input:focus{border-color:#5b3a6e;box-shadow:0 0 0 2px rgba(91,58,110,.13)}
    .login-field input::placeholder{color:#a49a8a}
    .login-field.code input{font:28px/1.2 "Segoe UI",system-ui,sans-serif;letter-spacing:.22em;padding:12px 13px}
    .login-consent{display:flex;align-items:flex-start;gap:9px;margin:2px 0 18px;color:#6b6256;font:11px/1.45 "Segoe UI",system-ui,sans-serif}
    .login-consent input{margin:2px 0 0;accent-color:#5b3a6e}
    .login-consent a{color:#5b3a6e}
    .login-submit{width:100%;border:0;background:#232019;color:#f3ede1;padding:14px 17px;font:650 11px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:.13em;text-transform:uppercase;cursor:pointer}
    .login-submit:hover{background:#5b3a6e}
    .login-error{margin:0 0 18px;padding:11px 12px;border-left:2px solid #8d2f2a;background:#fdf4f3;color:#8d2f2a;font:12px/1.45 "Segoe UI",system-ui,sans-serif}
    .login-switch{display:flex;flex-wrap:wrap;gap:8px 20px;margin:19px 0 0;padding-top:16px;border-top:1px solid rgba(35,32,25,.13);font:11px/1.5 "Segoe UI",system-ui,sans-serif;color:#6b6256}
    .login-switch a{color:#5b3a6e;text-decoration:none;border-bottom:1px solid rgba(91,58,110,.3)}
    .login-switch a:hover{color:#232019;border-color:#232019}
    .login-help{margin:16px 0 0;color:#6b6256;font:11px/1.5 "Segoe UI",system-ui,sans-serif}
    .login-back{display:inline-block;margin:24px 0 0;color:#6b6256;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;text-decoration:none}
    .login-back:hover{color:#232019}
    .login-note{margin:18px 0 0;color:#6b6256;font:11px/1.4 "Segoe UI",system-ui,sans-serif}
    .login-foot{margin:0;color:#6b6256;font:11px/1.5 "Segoe UI",system-ui,sans-serif}

    .login-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:22px 0 0;border-top:1px solid rgba(35,32,25,.16);border-bottom:1px solid rgba(35,32,25,.16)}
    .login-stat{padding:10px 10px 10px 0;border-right:1px solid rgba(35,32,25,.12)}
    .login-stat:last-child{border-right:0}
    .login-stat strong{display:block;color:#232019;font:400 28px/1 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;letter-spacing:-.04em}
    .login-stat span{display:block;margin-top:4px;color:#6b6256;font:650 11px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:.13em;text-transform:uppercase}
    .login-keeps{margin:18px 0 0;padding:14px 0 0;border-top:1px solid rgba(35,32,25,.15);max-width:390px}
    .login-keeps .k{margin:0 0 8px;color:#82541f;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.16em;text-transform:uppercase}
    .login-keeps ul{list-style:none;margin:0;padding:0;display:grid;gap:5px}
    .login-keeps li{color:#4d453b;font:12px/1.45 "Segoe UI",system-ui,sans-serif;padding-left:12px;position:relative}
    .login-keeps li:before{content:"";position:absolute;left:0;top:.55em;width:5px;height:5px;border-radius:50%;background:#82541f}
    .login-points{display:flex;flex-wrap:wrap;gap:7px;margin-top:16px;padding-top:0;border-top:0;max-width:none}
    .login-points li{display:inline-flex;gap:0;padding:5px 8px;border:1px solid rgba(35,32,25,.16);border-radius:999px;color:#6b6256;font:650 11px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:.05em;text-transform:uppercase;background:rgba(251,247,238,.55)}
    .login-points b{display:none}
    .login-roles{display:flex;gap:0;margin:0 0 20px;border:1px solid rgba(35,32,25,.18);background:rgba(243,237,225,.55)}
    .login-roles a{flex:1;display:flex;align-items:center;justify-content:center;min-height:44px;padding:8px 6px;color:#6b6256;font:650 11px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:.09em;text-transform:uppercase;text-decoration:none;border-right:1px solid rgba(35,32,25,.12)}
    .login-roles a:last-child{border-right:0}
    .login-roles a:hover{color:#232019;background:rgba(255,255,255,.45)}
    .login-roles a.is-on{background:#232019;color:#f3ede1}
    .login-code-field{margin:0 0 16px}
    .login-code-label{display:block;margin-bottom:7px;color:#3b342b;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase}
    .login-code-row{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px}
    .login-code-row input{width:100%;min-width:0;height:52px;border:1px solid rgba(35,32,25,.25);border-radius:0;background:#fffdf8;color:#232019;text-align:center;font:400 24px/1 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;outline:none}
    .login-code-row input:focus{border-color:#5b3a6e;box-shadow:0 0 0 2px rgba(91,58,110,.13)}
    .login-code-row input:invalid{border-color:rgba(141,47,42,.42)}
    .login-code-hint{display:block;margin-top:6px;color:#6b6256;font:11px/1.45 "Segoe UI",system-ui,sans-serif;font-style:normal}
    .login-password{position:relative;display:block}
    .login-password input{padding-right:60px}
    .login-password button{position:absolute;right:0;top:0;height:100%;min-width:52px;border:0;background:transparent;color:#5b3a6e;font:650 11px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
    .login-password button:hover{color:#232019}
    .login-switch a{display:inline-flex;align-items:center;min-height:44px;line-height:1.35}
    .login-back{display:inline-flex;align-items:center;min-height:44px}
    .login-library-link{display:inline-flex;align-items:center;min-height:44px;margin-top:8px;color:#5b3a6e;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;text-decoration:none;border-bottom:1px solid rgba(91,58,110,.32)}

    @media(max-width:760px){
      html[data-theme] body:has(#login-room) .sheet{padding:0 18px 28px}
      #login-room{grid-template-columns:1fr;gap:30px;padding-top:24px}
      .login-intro{padding-top:0}.login-intro h1{font-size:46px}.login-card{padding:22px 16px}
      .login-stats{margin-top:16px}.login-stat strong{font-size:23px}.login-stat span{font-size:11px}
      .login-points{display:flex;margin-top:14px}.login-points li{font-size:11px;padding:5px 7px}
      .login-code-row{gap:5px}.login-code-row input{height:46px;font-size:21px}
      .login-roles a{font-size:11px;min-height:44px}
      .login-field.code input{font-size:24px}
    }
  </style>
  <div id="login-room">
    <section class="login-intro">
      ${brand}
      <p class="login-kicker">Jollimo · reading room</p>
      <h1>${isSignup ? "A place<br><em>on the shelf.</em>" : isTeacher ? "The club,<br><em>in hand.</em>" : isJoin ? "A text,<br><em>a Club.</em>" : "The reading<br><em>room.</em>"}</h1>
      <p class="login-lede">${isSignup ? "One email, one password. Keep your place, write in the margins, and join a Club when you are ready." : isTeacher ? "The console for the person who holds the club together: reading, margins, and the week ahead." : isJoin ? "Join a Club, choose a pen name, and start reading. The texts are free and the margins are yours." : LIBRARY.works + " works. One place to keep your place. An open shelf, search inside every text, and margin notes beside the line."}</p>
      <div class="login-stats" aria-label="Library size">
        <div class="login-stat"><strong>${LIBRARY.works}</strong><span>works</span></div>
        <div class="login-stat"><strong>${LIBRARY.authors}</strong><span>authors</span></div>
        <div class="login-stat"><strong>${LIBRARY.units.toLocaleString("en-GB")}</strong><span>units</span></div>
        <div class="login-stat"><strong>${LIBRARY.rooms}</strong><span>clubs</span></div>
      </div>
      <div class="login-keeps"><p class="k">What signing in keeps</p><ul>
        <li>Your page, exactly where you stopped</li>
        <li>Margin notes beside the line you wrote them on</li>
        <li>Your 7-day reading streak and this week's reading</li>
        <li>Your Atlas links and circle activity</li>
      </ul></div>
      <ul class="login-points">
        <li><b>01</b><span>Public domain</span></li>
        <li><b>02</b><span>Notes in the margin</span></li>
        <li><b>03</b><span>No ads</span></li>
        <li><b>04</b><span>No feed</span></li>
      </ul>
      <a class="login-library-link" href="/shelf">Browse the open shelf →</a>
      <a class="login-back" href="/welcome">← the first page</a>
    </section>
    <section class="login-card" aria-labelledby="login-title">
      ${errorBlock}
      <p class="login-kicker">${isSignup ? "New reader" : isTeacher ? "Club lead access" : isJoin ? "New reader" : isCode ? "Reader sign-in" : "Sign in"}</p>
      <h2 id="login-title">${isSignup ? "Create your account." : isTeacher ? "Open the console." : isJoin ? "Join your Club." : isCode ? "Come back in." : "Welcome back."}</h2>
      <p class="login-sub">${isSignup ? "Use your email. We will send one link to confirm it." : isTeacher ? "Sign in with your club lead email and password." : isJoin ? "Your club lead has the Club code. Choose six digits and a password only you know." : isCode ? "Enter your six-digit reader code and password." : "Readers and club leads use the same door. Enter your email and password."}</p>
      ${isSignup ? signupForm() : isTeacher ? signInForm({ operator2fa }) : isJoin ? joinForm() : isCode ? readerForm() : signInForm({ operator2fa })}
      ${notice}
      ${foot}
    </section>
  </div>
  <script>
    (function () {
      document.querySelectorAll("[data-code-cells]").forEach(function (wrap) {
        var hidden = wrap.querySelector("[data-code-value]");
        var cells = Array.from(wrap.querySelectorAll(".login-code-row input"));
        var sync = function () { hidden.value = cells.map(function (c) { return c.value; }).join(""); };
        cells.forEach(function (cell, index) {
          cell.addEventListener("input", function () {
            cell.value = cell.value.replace(/\D/g, "").slice(-1);
            sync();
            if (cell.value && index < cells.length - 1) cells[index + 1].focus();
          });
          cell.addEventListener("keydown", function (event) {
            if (event.key === "Backspace" && !cell.value && index > 0) {
              cells[index - 1].focus();
              cells[index - 1].value = "";
              sync();
              event.preventDefault();
            }
          });
          cell.addEventListener("paste", function (event) {
            var digits = (event.clipboardData ? event.clipboardData.getData("text") : "").replace(/\D/g, "").slice(0, 6);
            if (!digits) return;
            event.preventDefault();
            cells.forEach(function (input, i) { input.value = digits[i] || ""; });
            sync();
            cells[Math.min(digits.length, cells.length - 1)].focus();
          });
        });
        var form = wrap.closest("form");
        if (form) form.addEventListener("submit", function (event) {
          sync();
          if (hidden.value.length !== 6) {
            event.preventDefault();
            var empty = cells.find(function (cell) { return !cell.value; }) || cells[0];
            empty.focus();
          }
        });
      });
      document.querySelectorAll("[data-reveal-password]").forEach(function (button) {
        button.addEventListener("click", function () {
          var input = button.parentElement.querySelector("input");
          var show = input.type === "password";
          input.type = show ? "text" : "password";
          button.textContent = show ? "Hide" : "Show";
          button.setAttribute("aria-label", show ? "Hide password" : "Show password");
        });
      });
    })();
  </script>`;

  return shell("", "");
}


function codeCells(label, hint, autocomplete = "one-time-code") {
  const cells = Array.from({ length: 6 }, (_, i) =>
    `<input type="text" inputmode="numeric" pattern="[0-9]" maxlength="1" ${i === 0 ? `autocomplete="${autocomplete}"` : 'autocomplete="off"'} aria-label="Digit ${i + 1} of 6">`
  ).join("");
  return `<div class="login-code-field">
    <span class="login-code-label">${esc(label)}</span>
    <div class="login-code" data-code-cells>
      <input type="hidden" name="code" data-code-value>
      <div class="login-code-row">${cells}</div>
    </div>
    <em class="login-code-hint">${esc(hint)}</em>
  </div>`;
}

function passwordField(label, autocomplete) {
  return `<label class="login-field"><span>${esc(label)}</span>
    <span class="login-password"><input name="password" type="password" autocomplete="${autocomplete}" required><button type="button" data-reveal-password aria-label="Show password">Show</button></span>
  </label>`;
}

function roleTabs({ teacher, join }) {
  return `<nav class="login-roles" aria-label="How you belong">
    <a href="/login" class="${!teacher && !join ? "is-on" : ""}" ${!teacher && !join ? 'aria-current="page"' : ""}>Reader</a>
    <a href="/login?as=lead" class="${teacher ? "is-on" : ""}" ${teacher ? 'aria-current="page"' : ""}>Club lead</a>
    <a href="/login?as=reader&mode=join" class="${join ? "is-on" : ""}" ${join ? 'aria-current="page"' : ""}>Join</a>
  </nav>`;
}

function readerForm() {
  return `<form method="post" action="/login" class="login-form" data-code-form>
    ${codeCells("Your six-digit reader code", "Example shape: 4 8 2 0 1 7. Not your name or a school number.")}
    ${passwordField("Password", "current-password")}
    <button class="login-submit" type="submit">Enter the reading room</button>
    <div class="login-switch"><a href="/login">Use your email instead →</a><a href="/steward-request">Forgot your code? →</a></div>
    <p class="login-help" id="recover-code">Legacy six-digit accounts only. New readers sign in with an email. Forgot your code? Ask your club lead for a new one.</p>
  </form>`;
}

function signInForm({ operator2fa = false } = {}) {
  return `<form method="post" action="/login" class="login-form">
    <label class="login-field"><span>Email</span><input name="email" type="text" inputmode="email" autocomplete="username" placeholder="you@example.com" required></label>
    ${passwordField("Password", "current-password")}
    ${operator2fa ? `<label class="login-field"><span>Authenticator code <em>Operator accounts only</em></span><input name="totp" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="000000"></label>` : ""}
    <button class="login-submit" type="submit">Sign in</button>
    <div class="login-switch"><a href="/forgot">Forgot your password?</a><a href="/signup">New to Jollimo? Create an account →</a></div>
    <p class="login-help">Have a six-digit reader code? <a href="/login?mode=code">Sign in with a code</a>. Joining a class? <a href="/join">Use a club code</a>.</p>
  </form>`;
}

function signupForm() {
  return `<form method="post" action="/signup" class="login-form">
    <label class="login-field"><span>Email</span><input name="email" type="email" maxlength="254" autocomplete="email" placeholder="you@example.com" required></label>
    <label class="login-consent"><input type="checkbox" name="consent" value="yes" required><span>I have read <a href="/privacy" target="_blank">what Jollimo keeps</a>.</span></label>
    <button class="login-submit" type="submit">Create account</button>
    <div class="login-switch"><a href="/login">Already have an account? Sign in →</a></div>
    <p class="login-help">We will send one email to confirm your address. After you confirm it, you will choose your password.</p>
  </form>`;
}

function joinForm() {
  return `<form method="post" action="/class-join" class="login-form" data-code-form>
    <label class="login-field"><span>Club code</span><input name="classCode" maxlength="6" autocomplete="off" placeholder="ABC123" style="text-transform:uppercase" required><em>Your club lead reads this out.</em></label>
    ${codeCells("Choose your six digits", "These are you, every time you sign in.")}
    <label class="login-field"><span>Choose a password</span><span class="login-password"><input name="password" type="password" minlength="8" autocomplete="new-password" required><button type="button" data-reveal-password aria-label="Show password">Show</button></span></label>
    <label class="login-consent"><input type="checkbox" name="consent" value="yes" required><span>I have read <a href="/privacy" target="_blank">what Jollimo keeps</a>.</span></label>
    <button class="login-submit" type="submit">Start reading</button>
    <div class="login-switch"><a href="/login">Already a reader? Sign in →</a></div>
    <p class="login-help">Your pen name is given to you. You can change it later.</p>
  </form>`;
}

export const joinView = (error) => `

  <header class="head"><p class="k">join a Club</p><h1>Your slip has two things on it.</h1>

  <p class="lede">The code tells the door it is you. The token names your Club. Then you choose a password only you know.</p></header>

  ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}

  <form class="card form" method="post" action="join">

    <label>Code from the slip<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>

    <label>Token from the slip<input name="token" maxlength="6" style="text-transform:uppercase" required></label>

    <label>Choose a password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>


    <button class="act" type="submit">Join</button>

  </form>

  <p class="small"><a href="login">← back to the front door</a></p>`;



/** Slips: one row per reader, printable, with a blank for the password. The steward keeps a copy; that is the mapping. */

export function slipsView({ sections = [], chosen = null, issued = [], existing = [] }) {

  const issuedRows = issued

    .map(

      (slip) => `<tr>

      <td class="mono">${esc(slip.code)}</td>

      <td class="mono">${esc(slip.token)}</td>

      <td class="blank"></td>

    </tr>`,

    )

    .join("");

  const existingRows = existing

    .map(

      (slip) => `<tr class="old">

      <td class="mono">${esc(slip.code)}</td>

      <td class="mono quiet">—</td>

      <td class="blank">${slip.claimed ? "joined" : "not yet joined"}</td>

    </tr>`,

    )

    .join("");

  const rows = issuedRows + existingRows;



  return `

  <header class="head">

    <p class="k">slips · ${esc(chosen ? chosen.name : "no Club yet")}</p>

    <h1>One invitation for each reader.</h1>

    <p class="lede">The code is theirs alone; the token says which Club. Print this page, cut it up, and keep a copy — that copy is how you know which child a code belongs to.</p>

  </header>

  ${sections.length > 1 ? `<nav class="sections">${sections.map((section) => `<a class="pill${chosen && section.id === chosen.id ? " on" : ""}" href="slips?section=${esc(section.id)}">${esc(section.name)}</a>`).join("")}</nav>` : ""}

  ${issued.length ? `<section class="card"><p><strong>${issued.length} new slip${issued.length === 1 ? "" : "s"}.</strong> Print this page now — the tokens below are shown once and cannot be recovered.</p></section>` : ""}

  <form class="card form" method="post" action="slips${chosen ? `?section=${esc(chosen.id)}` : ""}">

    <label>How many readers?<input name="count" type="number" min="1" max="60" value="10" required></label>

    <button class="act" type="submit">Make slips</button>

  </form>

  ${rows ? `<table class="grid slips"><thead><tr><th>code</th><th>token</th><th>password (reader fills in)</th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="small">No slips yet.</p>`}

  <p class="small"><a href="console${chosen ? `?section=${esc(chosen.id)}` : ""}">← back to the Club</a></p>`;

}



export const newSectionCard = (error) => `

  ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}

  <section class="card">

    <h2 class="k">make your first Club</h2>

    <p class="small">A Club is a section of your timetable. Readers join it with a slip; you see only yours.</p>

    <form method="post" action="sections" class="form tight">

      <label>Club name<input name="name" placeholder="Year 12 · Section A" maxlength="60" required></label>

      <button class="act" type="submit">Create Club</button>

    </form>

  </section>`;





/** THE PUPIL'S OWN PAGE. Their reading, their notes count, where to carry on — and no comparison with anyone else. */

export function profileView(books, code, notes = [], penName = "", message = "") {

  const rows = books

    .map(

      (book) => `

    <li class="profile-book">

      <div class="pb-head">

        <a href="${esc(book.continueAt)}">${esc(book.title)}</a>

        <span class="pb-pct">${Math.round(book.progress * 100)}%</span>

      </div>

      <div class="pb-bar"><span style="width:${Math.min(100, Math.round(book.progress * 100))}%"></span></div>

      <p class="pb-meta">${book.chaptersStarted} part${book.chaptersStarted === 1 ? "" : "s"} opened · ${book.minutes < 1 ? "under a minute" : book.minutes + " minute" + (book.minutes === 1 ? "" : "s")} · ${book.notes} note${book.notes === 1 ? "" : "s"}</p>

    </li>`,

    )

    .join("");



  return `

  <header class="head">

    <p class="k">your reading${penName ? " · " + esc(penName) : ""}${code ? " · code " + esc(code) : ""}</p>

    <h1>What you have read.</h1>

    <p class="lede">Only you and your club lead can see this page. It is a bookmark, not a grade. Every annotation you save goes to your Club wall.</p>
    <p><a class="pill" href="/leaderboard">Class leaderboard</a></p>

  </header>

  ${message}

  <section class="card pseudonym-card">
    <h2 class="k">your pseudonym</h2>
    <form method="post" action="/pseudonym" class="form tight">
      <label>Pen name
        <input name="penName" value="${esc(penName)}" maxlength="24" minlength="2" required autocomplete="nickname">
      </label>
      <p class="small">This is the name classmates see on your annotations, replies and class messages. It must be unique in your Club.</p>
      <button class="act" type="submit">Save pseudonym</button>
    </form>
  </section>


  ${books.length ? `<ul class="profile-list">${rows}</ul>` : notes.length ? "" : `<section class="card"><p>Nothing yet. Open a book and read a few blocks — this page fills in as you go.</p></section>`}

  ${notes.length ? `<section class="card notes-archive">

    <div class="notes-head">

      <h2 class="k">your annotations</h2>

      <span class="notes-count" id="notes-count">${notes.length} note${notes.length === 1 ? "" : "s"}</span>

    </div>

    <div class="notes-toolbar">

      <input id="notes-search" type="search" placeholder="Search your annotations…" aria-label="Search your annotations" />

      <select id="notes-book" aria-label="Filter annotations by text">

        <option value="">All books</option>

        ${[...new Set(notes.map((note) => note.bookTitle))].map((title) => `<option value="${esc(title)}">${esc(title)}</option>`).join("")}

      </select>

      <div class="notes-downloads">

        <a class="pill" href="/notes-export?format=md" download>Markdown</a>

        <a class="pill" href="/notes-export?format=csv" download>CSV</a>

        <a class="pill" href="/notes-export?format=json" download>JSON</a>

      </div>

    </div>

    <ul class="own-notes" id="own-notes">

      ${notes.map((note) => `<li class="own-note" data-book="${esc(note.bookTitle)}" data-search="${esc(`${note.bookTitle} ${note.chapter || ""} ${note.unit || ""} ${note.quote || ""} ${note.body || ""} ${note.tag || ""}`.toLowerCase())}">

        <p class="on-quote">${note.quote ? `“${esc(note.quote)}”` : esc(note.bookTitle)}</p>

        <p class="on-body">${esc(note.body)}</p>

        <p class="on-where"><a href="${esc(note.href)}">${esc(note.bookTitle)}${note.chapter ? ` · chapter ${esc(note.chapter)}` : ""}${note.unit ? ` · ${esc(note.unit)}` : ""}</a></p>

        <p class="on-meta">${note.at ? new Date(note.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""} · ${esc(note.tag || "observation")}${note.subtype ? ` · ${esc(note.subtype)}` : ""} · ${note.shared ? "shared" : "private"}</p>

      </li>`).join("")}

    </ul>

    <p class="notes-empty" id="notes-empty" hidden>No notes match that search.</p>

  </section>

  <script>

    (() => {

      const search = document.getElementById("notes-search");

      const book = document.getElementById("notes-book");

      const list = document.getElementById("own-notes");

      const count = document.getElementById("notes-count");

      const empty = document.getElementById("notes-empty");

      if (!search || !book || !list) return;

      const rows = [...list.querySelectorAll(".own-note")];

      const apply = () => {

        const query = search.value.trim().toLowerCase();

        const chosen = book.value;

        let shown = 0;

        for (const row of rows) {

          const visible = (!query || row.dataset.search.includes(query)) && (!chosen || row.dataset.book === chosen);

          row.hidden = !visible;

          if (visible) shown += 1;

        }

        count.textContent = shown + (shown === 1 ? " note" : " notes");

        empty.hidden = shown !== 0;

      };

      search.addEventListener("input", apply);

      book.addEventListener("change", apply);

    })();

  </script>` : ""}

  ${deleteControl()}
  <p class="small"><a href="/shelf">← the shelf</a> · <a href="privacy">privacy</a> · <a href="#" class="profile-print" onclick="window.print();return false;">save this page as PDF</a> · <a href="logout">sign out</a></p>`;

}





/** WHAT IS KEPT, IN PLAIN WORDS. Short because it must be true, not because it is a legal form. */

export function privacyView() {
  return `
<header class="head"><p class="k">privacy</p><h1>What Jollimo keeps.</h1>
<p class="lede">Reading is personal. This page says what we keep, who can see it, when an external AI provider sees it, and how to remove it.</p></header>

<section class="card"><h2 class="k">not for profit</h2>
<p>Jollimo is a not-for-profit personal project that aims to improve the quality of my personal book club. Jollimo does not, in any way, profit from its activities.</p></section>

<section class="card"><h2 class="k">what is stored</h2>
<ul>
<li><strong>Your email address</strong> — if you sign up with one, it is kept on your account so you can sign in, confirm your address and reset a forgotten password. Other readers never see it. The operator sees it for account support; a club lead seat uses it to receive the invitation.</li>
<li><strong>Your six-digit code</strong> — only for accounts made with a club code. It is stored scrambled. Your club lead can see it on their reader list to help you sign in; it is never shown to classmates as a display name.</li>
<li><strong>Your password</strong> — stored in a form nobody can read. It cannot be recovered. It can only be reset.</li>
<li><strong>What you read and how you work</strong> — the text, the part, the block, seconds recorded, attention summaries, standings and rewards. Teacher-facing views compare your reading with your Club's work.</li>
<li><strong>Your writing</strong> — annotations, replies, claims and challenges, glossary entries and definitions, glossary debates, handout notes, class-room messages and polls, private messages, checkpoint answers and AI drafts, lifts, traces, reading links and club texts, together with votes. Each item carries your account id and the time it was written.</li>
<li><strong>Technical records</strong> — sessions, devices, push subscriptions, notifications and event logs. Some event metadata holds counts, timings and draft text. These records keep you signed in, deliver alerts, run the product and help investigate problems.</li>
</ul></section>

<section class="card"><h2 class="k">what is not stored</h2>
<p>No real name for readers, no number from school, no school, no marks, no grades, no photographs. Readers who use a six-digit code do not need an email at all. Your six digits are chosen by you and are not derived from anything the school holds. We do not ask for your phone number or home address.</p></section>

<section class="card"><h2 class="k">club lead requests</h2>
<p>A request for a club lead seat stores an adult's name, email address and message so Tom can reply. It is not linked to any reader, and it creates no account until Tom makes one.</p></section>

<section class="card"><h2 class="k">automatic screening and AI</h2>
<p>Writing that can be seen by your Club — annotations, replies, class-room messages and polls, private messages, claims, challenges, glossary debate, definitions, lifts, traces, intertext evidence and handout notes — is checked automatically for signs of harm: self-harm, threats, bullying and personal contact details. To do that, the text (and only that text) is sent to an external AI safety provider configured by the operator. If the provider is unavailable, rule-based checks still run for most writers; a writer that cannot be checked is not posted.</p>
<p>A hit is stored as a flag with an excerpt and a short rationale and shown to your club lead and the operator. Urgent hits (self-harm, threats, personal details) also send an alert notification to them. Flagged text is hidden from the class until a teacher reviews it. The AI never punishes or grades you; a human decides.</p>
<p>Two teacher tools call the AI only when the teacher clicks. “Ask AI to check” on a review vote sends the vote's text. “Generate AI draft” on a checkpoint sends the reader's checkpoint answer. No AI check runs just from opening a page. The provider receives that submitted text for the request.</p></section>

<section class="card"><h2 class="k">who can see what</h2>
<ul>
<li><strong>Your reading progress</strong> — you, your club lead, and the operator. A public profile shows only your pen name, shared annotations and totals.</li>
<li><strong>An annotation</strong> — a new annotation is saved privately while automatic checks run. If they pass, it is published to your Club under your pen name. If a check hits, it stays hidden and a teacher reviews it. Private or held annotations are not shown to classmates; your club lead sees only shared annotations on the reader record, and the operator can access records for support and safety. A flag's excerpt is shown to your club lead and the operator.</li>
<li><strong>Class-room messages, polls, claims, challenges, glossary entries, definitions, handout notes, lifts, traces and reading links</strong> — your Club and its lead under your pen name; the operator can access them for safety and support.</li>
<li><strong>Private messages</strong> — you and your club lead, and the operator for safety and support. They are screened; flagged messages are not delivered.</li>
<li><strong>Checkpoints</strong> — you, your club lead and the operator. AI drafts, once generated by a teacher, are visible to your club lead.</li>
<li><strong>Your real name</strong> — readers are never asked for one and nobody on this site has it. A club lead's name and email are kept for their seat.</li>
</ul></section>

<section class="card"><h2 class="k">what a leak could reveal — and could not</h2>
<p>Suppose someone published this database tomorrow. It would show how accounts read and wrote, and the writing itself. Passwords are stored in a form nobody can read. Accounts made with a six-digit code carry no name or email and the code is scrambled, so they would not say who those readers are by themselves. Accounts made with an email carry that address, which could identify the reader. Push subscriptions identify a browser endpoint. No system can promise that free writing never reveals who someone is.</p></section>

<section class="card"><h2 class="k">sharing your writing</h2>
<p>Annotations are published to your Club after the automatic check passes, under your pen name. If a check raises a concern, the annotation is held and hidden until a teacher reviews it. Held items stay hidden unless a teacher releases them.</p></section>

<section class="card"><h2 class="k">how long</h2>
<p>We keep an active account's records while you use Jollimo and while your Club needs them. Jollimo does not currently run an automatic one-school-year purge; the operator clears records on request and when a Club or account is archived. If you ask for deletion, your club lead and the operator handle it, and the data is erased as described below rather than hidden.</p></section>

<section class="card"><h2 class="k">removing it</h2>
<p>Deletion is on request. Ask from your profile. Your club lead approves the request and the operator executes it; the operator can also delete an account directly. Execution removes the account itself and the data linked to it: reading records, annotations and replies, claims, glossary entries and votes, class-room messages and events, private messages, checkpoint answers and AI drafts, reading links, lifts, traces, notifications, push subscriptions, sessions and devices. Removed rows are deleted, not hidden.</p></section>

<p class="small"><a href="login">← back</a></p>`;
}

/** WHAT WAS DELETED, IN NUMBERS. A deletion that cannot be reported cannot be proved. */
export function deletedView(counts, whose) {
  return `
  <header class="head">
    <p class="k">deleted</p>
    <h1>That is gone.</h1>
<p class="lede">Everything this site held about ${esc(whose)} account has been removed from the database.</p>
  </header>
  <section class="card">
    <p><strong>${counts.reading}</strong> reading record${counts.reading === 1 ? "" : "s"} removed.</p>
    <p><strong>${counts.notes}</strong> note${counts.notes === 1 ? "" : "s"} removed.</p>
<p class="small">The account itself, its sign-in credentials, messages, class-room posts, votes and checkpoint drafts were removed too. Nothing here is hidden rather than erased.</p>
  </section>
  <p class="small"><a href="login">← back</a></p>`;
}

/** The control itself, on the profile. Deletion is a request, not a button that deletes. */
export function deleteControl() {
  return `
  <section class="card danger">
    <h2 class="k">request deletion</h2>
<p class="small">Deletion is on request. Your club lead approves it, then the operator erases your account and all linked data: reading, writing, messages, class-room posts, votes, checkpoint drafts, notifications, sessions and devices. You cannot undo it and you will not be able to sign in afterwards.</p>
    <form method="post" action="request-deletion" class="form tight">
<label class="check"><input type="checkbox" name="confirm" value="yes" required> Yes, ask my club lead to delete my account and all my data</label>
      <button class="act danger" type="submit">Ask my club lead</button>
    </form>
  </section>`;
}

/** THE TEACHER'S SOCIAL SCREEN: who is reading, what has been shared, what the Clubs say. */
export function socialView(board, sharedNotes, sectionName) {
  const rows = board
    .map((row) => `<tr><td><a href="/reader-record?id=${esc(row.id || "")}">${esc(row.penName)}</a> <span class="code inline">${esc(row.code || "")}</span></td><td>${row.blocks}</td><td>${esc(row.minutesLabel ?? row.minutes)}</td><td>${row.notes}</td>
      <td>${row.pastedNotes ? `<span class="pasted">${row.pastedNotes}</span>` : "—"}</td></tr>`)
    .join("");
  const notes = sharedNotes
    .map(
      (note) => `<blockquote class="note">
        <p class="q">“${esc(note.quote)}”</p>
        <p>${esc(note.body)}</p>
        ${pasteCueHtml(note.pasteCue)}
        <p class="small">${esc(note.where || "")} · ${esc(note.tag || "")}${note.subtype ? ` · ${esc(note.subtype)}` : ""}</p>
        <form method="post" action="social-delete" class="inline"><input type="hidden" name="kind" value="note"><input type="hidden" name="id" value="${esc(note.id)}"><button class="ghost" type="submit">remove</button></form>
      </blockquote>`,
    )
    .join("") || "<p class='small'>Nothing shared yet.</p>";
  return `
  <header class="head"><p class="k">console · club lead</p><h1>What the Club is doing.</h1>
  <p class="lede">${esc(sectionName || "your Club")} · participation, shared annotations and the shared fields. Nothing here is a grade.</p>
  <p><a class="pill" href="password">change your password</a> <a class="pill" href="/api/export-json">download everything (JSON)</a> <a class="pill" href="/review">review votes and flags</a> <a class="pill" href="/clubs">clubs</a> <a class="pill" href="/standing">class standing</a></p></header>

  <section class="card">
    <h2 class="k">the board · how much, not how good</h2>
    <table class="grid">
      <thead><tr><th>reader</th><th>blocks</th><th>minutes</th><th>notes</th><th>paste signals</th></tr></thead>
      <tbody>${rows || "<tr><td colspan='5'>No activity yet.</td></tr>"}</tbody>
    </table>
  </section>

  <section class="card">
    <h2 class="k">shared annotations</h2>
    ${notes}
  </section>

  <p class="small"><a href="/console">← the console</a></p>`;
}



// ---------------------------------------------------------------- the cockpit's view (COCKPIT_VIEW)
function catalogueReaderHref(catalogue, book, unit, unitKey = "") {
  if (unitKey) {
    const parts = String(unitKey).split("::");
    if (parts[0] === book && /^\d+$/.test(parts[1] || "")) return `/book/${encodeURIComponent(book)}/${parts[1]}/`;
  }
  const found = catalogue.find((entry) => entry.slug === book);
  const index = found ? found.units.findIndex((u) => u.title === unit) : -1;
  return index === -1
    ? `/book/${encodeURIComponent(book)}/1/`
    : `/book/${encodeURIComponent(book)}/${index + 1}/`;
}

export function consoleView(rows, held = 0, context = {}) {
  const sections = context.sections || [];
  const chosen = context.chosen || null;
  const classCode = context.classCode || "";
  const show = context.show || "all";
  const viewMode = context.view || "today";
  const reviews = context.reviews || {};
  const catalogue = context.catalogue || [];
  const assignments = context.assignments || [];
  const sectionQuery = chosen ? `?section=${esc(chosen.id)}` : "";
  const claimRows = context.claimActivity?.claims || [];
  const challengeRows = context.claimActivity?.challenges || [];

  const claimHref = (unit) => {
    const [book = "", chapter = "1"] = String(unit || "").split("::");
    return `/claims?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}&unit=${encodeURIComponent(unit || "")}`;
  };
  const nowHref = (raw) => {
    const parts = String(raw || "").split("::");
    return catalogueReaderHref(catalogue, parts[0] || "", parts.slice(1).join("::"));
  };

  const flagClassOf = (value) => String(value || "unknown").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const initialOf = (value) => { const name = String(value || "").trim(); return name ? name.slice(0, 1).toUpperCase() : "?"; };
  const consoleBrand = `<a class="brand-bar" href="/" aria-label="Jollimo home"><svg viewBox="0 0 52 52" fill="none" aria-hidden="true"><rect x="2" y="2" width="48" height="48" rx="13" fill="#4c1d95"/><path d="M31 12v20a5 5 0 0 1-10 0" stroke="#f8f5ee" stroke-width="5" stroke-linecap="round"/><path d="M31 12h7v9l-3.5-2.6L31 21z" fill="#f8f5ee"/></svg><span class="brand-word">jollimo<span class="brand-dot">.</span></span></a>`;
  const consoleWelcomeArt = `<svg viewBox="0 0 360 300" fill="none" aria-hidden="true" focusable="false"><defs><linearGradient id="console-page" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#f3e4ce"/></linearGradient><linearGradient id="console-cover" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#52316b"/><stop offset="1" stop-color="#2b183b"/></linearGradient><radialGradient id="console-halo" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#f0d49c"/><stop offset="1" stop-color="#e8c994" stop-opacity="0"/></radialGradient></defs><circle cx="180" cy="150" r="130" fill="url(#console-halo)" opacity=".42"/><circle cx="180" cy="150" r="114" stroke="#c5a05c" stroke-opacity=".24"/><circle cx="180" cy="150" r="96" stroke="#744e8e" stroke-opacity=".18" stroke-dasharray="2 7"/><ellipse cx="180" cy="244" rx="128" ry="14" fill="#3b2347" opacity=".12"/><path d="M44 108Q111 76 180 106L180 224Q111 194 44 226Z" fill="url(#console-cover)"/><path d="M316 108Q249 76 180 106L180 224Q249 194 316 226Z" fill="url(#console-cover)"/><path d="M60 96Q116 70 180 98L180 212Q121 186 60 214Z" fill="url(#console-page)" stroke="#d8c4a4"/><path d="M300 96Q244 70 180 98L180 212Q239 186 300 214Z" fill="url(#console-page)" stroke="#d8c4a4"/><g stroke="#b8a182" stroke-width="2" stroke-linecap="round" opacity=".52"><path d="M82 118Q115 106 154 115"/><path d="M82 137Q115 125 154 134"/><path d="M82 156Q115 144 154 153"/><path d="M82 175Q108 166 140 171"/><path d="M278 118Q245 106 206 115"/><path d="M278 137Q245 125 206 134"/><path d="M278 156Q245 144 206 153"/><path d="M278 175Q252 166 220 171"/></g><path d="M180 98L180 212" stroke="#b08a4f" stroke-width="3"/><path d="M180 96L197 104L197 158L188.5 151L180 158Z" fill="#c99a52"/><g fill="#c99a52"><path d="M85 56L89.2 66.8L100 71L89.2 75.2L85 86L80.8 75.2L70 71L80.8 66.8Z"/><circle cx="276" cy="64" r="4" opacity=".7"/><circle cx="297" cy="88" r="2.4" opacity=".55"/></g><path d="M58 82Q140 20 302 55" stroke="#c5a05c" stroke-opacity=".4" stroke-width="1.4" stroke-dasharray="1 8" stroke-linecap="round"/></svg>`;
  const shell = (body) => `<style>${CONSOLE_DESK_CSS}</style><script>document.body.classList.add("console-paper-body")</script><div id="console-desk"><header class="console-masthead">${consoleBrand}<div class="console-masthead-side"><span class="console-masthead-tag">Club lead desk</span><div class="console-masthead-tools"></div></div></header>${body}</div>`;
  const flash = `${context.error ? `<p class="console-flash bad" role="alert">${esc(context.error)}</p>` : ""}${context.notice ? `<p class="console-flash ok" role="status">${esc(context.notice)}</p>` : ""}`;

  if (!chosen) {
    return shell(`<section class="console-empty console-welcome">
      <div class="console-welcome-copy">
        <p class="kicker">Club Lead · first Club</p>
        <h1>Make the Club.</h1>
        <p>One set of readers. One text at a time. After you make it, every reader gets a code, and this desk shows what the Club is doing.</p>
        ${flash}
        <form method="post" action="/sections" class="console-first-form">
          <label><span>Club name</span><input name="name" placeholder="Year 12 · Section A" maxlength="60" required></label>
          <button type="submit">Create Club</button>
        </form>
      </div>
      <div class="console-welcome-art">${consoleWelcomeArt}</div>
    </section>`);
  }

  const viewHref = (view) => `/console?section=${esc(chosen.id)}${view === "today" ? "" : `&view=${esc(view)}`}`;
  const showHref = (flag) => `/console?section=${esc(chosen.id)}&view=people&show=${encodeURIComponent(flag)}#readers`;

  const nav = `<div class="console-desk-bar">
    <nav class="console-club-tabs" aria-label="Your Clubs"><span class="console-club-label">Clubs</span>${sections.map((section) => `<a class="club-tab ${chosen && section.id === chosen.id ? "is-active" : ""}" href="/console?section=${esc(section.id)}" ${chosen && section.id === chosen.id ? 'aria-current="page"' : ""}>${esc(section.name)}</a>`).join("")}</nav>
    <nav class="console-tabs console-desk-nav" aria-label="Club lead desk">
      <a class="${viewMode === "today" ? "on" : ""}" href="${viewHref("today")}">Today</a>
      <a class="${viewMode === "reading" ? "on" : ""}" href="${viewHref("reading")}">Reading</a>
      <a class="${viewMode === "people" ? "on" : ""}" href="${viewHref("people")}">People</a>
      <a href="/class-room${sectionQuery}">Class room</a>
      <a href="/console/reports${sectionQuery}">Reports</a>
      ${context.operator ? '<a href="/operator">Operator</a>' : ""}
      <span class="console-tab-spacer" aria-hidden="true"></span>
      <details class="console-manage"><summary>Manage</summary><div class="console-manage-menu">
        <form method="post" action="/sections" class="new-group-form"><label><span>New Club</span><input name="name" maxlength="60" required placeholder="Year 12 · Section B"></label><button class="act" type="submit">Create Club</button></form>
        <form method="post" action="/api/sections-delete" class="new-group-form delete-group-form">
          <input type="hidden" name="section" value="${esc(chosen.id)}">
          <label><span>Archive this Club — type its name to confirm</span><input name="confirm" maxlength="60" required autocomplete="off" placeholder="${esc(chosen.name)}"></label>
          <button class="act danger" type="submit">Archive Club</button>
        </form>
      </div></details>
    </nav>
  </div>`;

  const codeBlock = `<div class="console-code"><span>Club code</span><strong>${esc(classCode || "—")}</strong><a href="/tokens${sectionQuery}">Invitation slips →</a></div>`;

  const counts = { all: rows.length, "reading now": 0, "has read": 0, "read, no note": 0, "not started": 0 };
  for (const row of rows) counts[row.flag] = (counts[row.flag] || 0) + 1;
  const countWord = (n) => ["zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"][n] || String(n);
  const readingNow = counts["reading now"] || 0;
  const readThisWeek = rows.filter((row) => row.flag !== "not started").length;
  const reviewTotal = (reviews.checkpoints || 0) + (reviews.claims || 0) + (reviews.readNoNote || 0);
  const heading = readingNow > 0
    ? `${countWord(readingNow)} ${readingNow === 1 ? "is" : "are"} reading now.`
    : readThisWeek > 0
      ? `${countWord(readThisWeek)} ${readThisWeek === 1 ? "has" : "have"} read this week.`
      : "The Club is quiet.";

  const clubReady = !rows.length;

  const hab = context.habitGroup;
  const sparkline = (values = []) => {
    const max = Math.max(1, ...values);
    return `<span class="habit-spark">${values.map((value) => `<i style="height:${value ? Math.max(5, Math.round((value / max) * 18)) : 2}px"></i>`).join("")}</span>`;
  };
  const week = hab
    ? `<div class="console-habit"><p class="k">this week</p><div class="pulse-facts"><span><strong>${hab.minutesNow}m</strong> reading</span><span><strong>${hab.notesNow}</strong> notes</span><span><strong>${hab.days.filter((day) => day.beats || day.notes).length}</strong> active days</span></div><p style="margin-top:10px">14-day rhythm ${sparkline(hab.days.map((day) => day.beats + day.notes))}</p></div>`
    : `<div class="console-habit"><p class="k">this week</p><p>No reading landed yet. Set a short text and the rhythm will appear here.</p></div>`;

  const review = reviewTotal
    ? `<section class="console-review" id="review">
      <div class="console-review-head"><h2>Waiting for you.</h2><span class="console-review-total">${reviewTotal}</span></div>
      ${reviews.checkpoints ? `<a class="review-row" href="/console/checkpoints${sectionQuery}"><span class="review-number">${reviews.checkpoints}</span><div><div class="review-label">checkpoint drafts</div><p class="review-detail">AI wrote a first pass. You decide what it means.</p></div><span class="review-arrow">→</span></a>` : ""}
      ${reviews.claims ? `<a class="review-row" href="#claims"><span class="review-number">${reviews.claims}</span><div><div class="review-label">claims to settle</div><p class="review-detail">Literary attention, anchored to words.</p></div><span class="review-arrow">→</span></a>` : ""}
      ${reviews.readNoNote ? `<a class="review-row" href="${showHref("read, no note")}"><span class="review-number">${reviews.readNoNote}</span><div><div class="review-label">read, no note</div><p class="review-detail">The reading gate, not a punishment.</p></div><span class="review-arrow">→</span></a>` : ""}
    </section>`
    : `<section class="console-review" id="review"><div class="console-review-head"><h2>Waiting for you.</h2></div><p class="console-clear"><strong>Queue clear.</strong> No drafts, claims or reading-gate flags need a decision.</p></section>`;

  const claimPanel = claimRows.length || challengeRows.length
    ? `<section class="console-claims" id="claims">
      <div class="console-claims-head"><div><p class="k">claims · literary attention</p><h2>What the class is naming.</h2></div><a class="pill link" href="${claimHref(claimRows[0]?.unit || challengeRows[0]?.unit || "")}">Open claims room →</a></div>
      <div class="console-claims-stats"><span><strong>${claimRows.length}</strong> ${claimRows.length === 1 ? "claim" : "claims"}</span><span><strong>${challengeRows.length}</strong> ${challengeRows.length === 1 ? "challenge" : "challenges"}</span><span class="small">Claims are anchored to selected words in the reading.</span></div>
      <ul class="console-claims-list">${claimRows.slice(0, 4).map((row) => `<li><span class="console-claim-element">${esc(String(row.tag || "").split(":").pop())}</span><a href="${claimHref(row.unit)}">${esc(String(row.body || "").slice(0, 120))}</a></li>`).join("")}</ul>
    </section>` : "";

  const current = assignments[0] || null;
  let currentReading = "";
  if (!current) {
    currentReading = `<section class="console-current"><div class="console-current-main"><p class="k">current reading</p><h2>Nothing set yet.</h2><p class="small">Set a text and it appears on every reader's page.</p></div><div class="console-current-side"><a class="console-primary" href="${viewHref("reading")}#set-reading">Set reading →</a></div></section>`;
  } else {
    const book = catalogue.find((entry) => entry.slug === current.book);
    const href = catalogueReaderHref(catalogue, current.book, current.unit, current.unit_key);
    const pct = current.total ? Math.round((current.started / current.total) * 100) : 0;
    const due = current.due_on ? new Date(current.due_on).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
    currentReading = `<section class="console-current">
      <div class="console-current-main"><p class="k">current reading</p><h2>${esc(current.unit)}</h2>${book && book.title !== current.unit ? `<p class="small">${esc(book.title)}${book.author ? " · " + esc(book.author) : ""}</p>` : ""}</div>
      <div class="console-current-side">
        <a class="console-primary" href="${href}" target="_blank" rel="noopener">Open the text ↗</a>
        <div class="console-current-facts"><span><strong>${current.started}</strong> of ${current.total} started</span><span><strong>${current.noted}</strong> noted</span>${due ? `<span>due ${esc(due)}</span>` : ""}</div>
        <div class="hw-bar"><span style="width:${pct}%"></span></div>
        <a class="console-secondary" href="${viewHref("reading")}#set-reading">Replace reading</a>
      </div>
    </section>`;
  }

  const tab = (key, label) => `<a class="${show === key ? "on" : ""}" data-filter="${esc(key)}" href="${showHref(key)}">${label} <b>${counts[key] ?? 0}</b></a>`;
  const rosterRows = rows.map((row) => {
    const nowCell = row.nowUnit
      ? `<a class="now-link" href="${nowHref(row.nowUnit)}" target="_blank" rel="noopener" title="Open where ${esc(row.penName || "this reader")} is reading">${esc(row.now || "—")} ↗</a>`
      : `<span class="now-title">${esc(row.now || "—")}</span>`;
    return `<tr data-flag="${esc(row.flag)}"${show !== "all" && row.flag !== show ? " hidden" : ""}>
      <td class="who" data-label=""><a class="reader-link" href="/reader-record?id=${esc(row.id)}"><span class="reader-avatar" aria-hidden="true">${esc(initialOf(row.code || row.penName))}</span><span class="code">${esc(row.code || "")}</span><span class="name">${esc(row.penName || "unnamed")}</span></a><a class="msg-jump" href="/messages?reader=${esc(row.id)}&section=${esc(chosen.id)}" title="Message ${esc(row.penName || "this reader")}" aria-label="Message ${esc(row.penName || "this reader")}">✉</a>${row.held ? `<form method="post" action="/console/release" class="row-release"><input type="hidden" name="account" value="${esc(row.id)}"><button class="ghost" type="submit">release device</button></form>` : ""}</td>
      <td class="reading-now-cell" data-label="Reading now">${row.live ? `<span class="live-dot" aria-hidden="true"></span>` : ""}${nowCell}</td>
      <td data-label="This week">${row.minutesLabel || (row.minutes ? row.minutes + " min" : "—")}</td>
      <td data-label="Notes">${row.notes}</td>
      <td data-label="Texts">${row.books || "—"}</td>
      <td data-label="Last seen">${esc(row.lastSeen)}</td>
      <td data-label="State"><span class="flag ${flagClassOf(row.flag)}">${row.flag}</span></td>
    </tr>`;
  }).join("");
  const rosterSection = `<section class="console-roster" id="readers">
    <div class="console-roster-head"><div><p class="k">the roster</p><h2>Readers</h2></div><span>${rows.length} in this Club · ${held ? `${held} held device${held === 1 ? "" : "s"}` : "no held devices"}</span></div>
    <nav class="console-filter" aria-label="Filter readers">${tab("all", "everyone")}${tab("reading now", "reading now")}${tab("read, no note", "read, no note")}${tab("not started", "not started")}</nav>
    <table class="grid">
      <thead><tr><th>reader</th><th>reading now</th><th>this week</th><th>notes</th><th>texts</th><th>last seen</th><th>state</th></tr></thead>
      <tbody>${rosterRows}<tr data-empty${rows.some((row) => show === "all" || row.flag === show) ? " hidden" : ""}><td colspan="7" class="small">Nobody in this filter yet.</td></tr></tbody>
    </table>
    <p class="console-footnote">A flag means a reader has read but not anchored a note. The reading gate, not a punishment.</p>
    <script>
      (() => {
        const roster = document.getElementById("readers");
        if (!roster) return;
        const links = [...roster.querySelectorAll(".console-filter a")];
        const list = [...roster.querySelectorAll("tbody tr[data-flag]")];
        const empty = roster.querySelector("tbody tr[data-empty]");
        const apply = (flag) => {
          links.forEach((a) => a.classList.toggle("on", (a.dataset.filter || "all") === flag));
          let any = false;
          for (const row of list) {
            const match = flag === "all" || row.dataset.flag === flag;
            row.hidden = !match;
            if (match) any = true;
          }
          if (empty) empty.hidden = any;
          const url = new URL(window.location.href);
          if (flag === "all") url.searchParams.delete("show");
          else url.searchParams.set("show", flag);
          url.hash = "";
          window.history.replaceState(null, "", url);
        };
        for (const link of links) {
          link.addEventListener("click", (event) => {
            event.preventDefault();
            apply(link.dataset.filter || "all");
          });
        }
      })();
    </script>
  </section>`;

  const liveRows = rows.filter((row) => row.live);
  const readingNowList = `<section class="console-now" id="reading-now">
    <div class="console-now-head"><div><p class="k">live</p><h2>${liveRows.length ? `${countWord(liveRows.length)} reading now.` : "Nobody reading now."}</h2></div>${liveRows.length ? `<a class="console-secondary" href="${viewHref("people")}">see all →</a>` : ""}</div>
    ${liveRows.length
      ? `<ul class="console-now-list">${liveRows.map((row) => `<li><span class="live-dot" aria-hidden="true"></span><span class="now-name">${esc(row.penName || "a reader")}</span>${row.nowUnit ? `<a class="now-link" href="${nowHref(row.nowUnit)}" target="_blank" rel="noopener">${esc(row.now || "reading")} ↗</a>` : `<span class="now-title">${esc(row.now || "reading")}</span>`}</li>`).join("")}</ul>`
      : `<p class="console-clear">No one has the text open in the last ten minutes.</p>`}
  </section>`;

  let body = "";
  if (viewMode === "reading") {
    body = `<header class="console-view-head">
      <p class="kicker">Reading</p>
      <h1>The reading plan.</h1>
      <p class="lede">Open the text, or set the next one. Every text links straight into the reading.</p>
    </header>
    ${currentReading}
    <div class="console-reading-grid">
      <div class="console-reading-main"><div class="console-homework">${homeworkList(context)}</div></div>
      <aside class="console-rail" id="set-reading">${homeworkCard(context)}</aside>
    </div>
    ${readingNowList}`;
  } else if (viewMode === "people") {
    body = `<header class="console-view-head">
      <p class="kicker">People</p>
      <h1>${rows.length} readers.</h1>
      <p class="lede">Pen names and six digits. The list that connects them to names stays with you.</p>
    </header>
    ${rosterSection}`;
  } else if (clubReady) {
    body = `<section class="console-empty console-ready" id="readers">
      <div class="console-ready-copy">
        <p class="kicker">Club lead · ${esc(chosen.name)}</p>
        <h1>The Club is ready.</h1>
        <p>No one has joined yet. Read the code to the Club, or make invitation slips for everyone. Readers choose <strong>Join with a club code</strong> on the sign-in page.</p>
        <div class="console-empty-actions">
          <a class="console-primary" href="${viewHref("reading")}#set-reading">Set the first reading</a>
          <a class="console-secondary" href="/tokens${sectionQuery}">Make invitation slips →</a>
        </div>
      </div>
      <div class="console-ready-side">${codeBlock}</div>
    </section>`;
  } else {
    body = `<header class="console-hero">
      <div>
        <p class="kicker">Club lead · ${esc(chosen.name)} · ${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Shanghai" })}</p>
        <h1>${heading}</h1>
        <p class="lede">You see pen names and six digits. The list that connects them to names stays with you. Nothing here is a grade.</p>
        <div class="console-actions-row"><a class="console-primary" href="${current ? catalogueReaderHref(catalogue, current.book, current.unit, current.unit_key) : viewHref("reading")}" ${current ? 'target="_blank" rel="noopener"' : ""}>${current ? "Open the text ↗" : "Set reading"}</a><a class="console-secondary" href="${viewHref("people")}">People (${rows.length}) →</a>${reviewTotal ? `<a class="console-secondary" href="#review">Review the queue (${reviewTotal}) →</a>` : ""}</div>
      </div>
      <div class="console-hero-side">${codeBlock}</div>
    </header>
    <section class="console-pulse">
      <div><p class="k">the Club</p><h2>${rows.length} reader${rows.length === 1 ? "" : "s"} on the shelf.</h2><div class="pulse-facts"><span><strong>${readingNow}</strong> reading now</span><span><strong>${readThisWeek}</strong> active this week</span><span><strong>${counts["read, no note"] || 0}</strong> need a note</span><span><strong>${rows.reduce((sum, row) => sum + Number(row.notes || 0), 0)}</strong> notes</span></div></div>
      ${week}
    </section>
    ${currentReading}
    ${review}
    ${claimPanel}
    ${(context.pendingDeletions || []).length ? `<section class="deletion-requests"><h2 class="k">deletion requests</h2><ul>${context.pendingDeletions.map((row) => `<li><a href="/reader-record?id=${esc(row.account_id)}">${esc(row.name)}</a> asked on ${new Date(row.requested_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · open their page to delete</li>`).join("")}</ul></section>` : ""}
    ${readingNowList}
    <div class="console-actions-row"><a href="/clubs">Circles</a><a href="/standing">Standing</a><a href="/review">Review votes and flags</a><a href="/privacy">Privacy</a></div>`;
  }

  return shell(`${nav}${flash}${body}`);
}

// ---------------------------------------------------------------- homework views (homeworkCard)
function homeworkCard(context = {}) {
  const chosen = context.chosen || null;
  const catalogue = context.catalogue || [];
  if (!chosen) return "";
  const preset = String(context.preset || "");
  const passage = String(context.passage || "").slice(0, 500);
  let presetChoice = null;
  for (const book of catalogue) {
    for (const [unitIndex, unit] of book.units.entries()) {
      const value = `${book.slug}::${unit.index || unitIndex + 1}::${unit.title}`;
      if (value === preset || `${book.slug}::${unit.title}` === preset) {
        presetChoice = { value, title: book.title, author: book.author, unit: unit.title };
        break;
      }
    }
    if (presetChoice) break;
  }
  return `
  <section class="card homework-set console-set-card">
    <div class="console-panel-head"><div><p class="k">Next reading</p><h2>Set reading</h2></div></div>
    <p class="console-set-lede">Choose what the Club reads next. It appears on every reader's page.</p>
    <form method="post" action="/api/assign" class="form homework-form" data-preset="${esc(presetChoice ? presetChoice.value : "")}">
      <input type="hidden" name="section" value="${esc(chosen.id)}">
      <div class="homework-picker">
        <label class="door-field" for="homework-search"><span>Text</span>
          <input id="homework-search" type="search" value="${esc(presetChoice ? `${presetChoice.title} — ${presetChoice.unit}` : "")}" placeholder="Search title, author or text…" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="homework-results" aria-autocomplete="list" required>
        </label>
        <input type="hidden" name="target" id="homework-target" value="${esc(presetChoice ? presetChoice.value : "")}">
        <input type="hidden" name="passage" value="${esc(passage)}">
        <div class="homework-results" id="homework-results" role="listbox" aria-label="Matching texts" hidden></div>
        <p class="homework-pick-status" id="homework-pick-status" aria-live="polite">${presetChoice ? "Preselected from the reading page." : ""}</p>
        ${passage ? `<p class="homework-passage"><span>selected passage</span>“${esc(passage)}”</p>` : ""}
      </div>
      <label class="door-field"><span>Due (optional)</span>
        <input type="date" name="due">
      </label>
      <label class="door-field"><span>Why this text (optional)</span>
        <input name="note" maxlength="300" placeholder="read it for Thursday's argument">
      </label>
      <button class="act door-submit" type="submit">Set it for this Club</button>
    </form>
    <script>
      (() => {
        const form = document.querySelector(".homework-form");
        if (!form) return;
        const input = form.querySelector("#homework-search");
        const target = form.querySelector("#homework-target");
        const list = form.querySelector("#homework-results");
        const status = form.querySelector("#homework-pick-status");
        let active = -1;
        const preset = form.dataset.preset;
        if (preset) {
          status.textContent = target.value ? "Preselected from the reading page." : "";
        }
        const close = () => {
          list.hidden = true;
          input.setAttribute("aria-expanded", "false");
          input.removeAttribute("aria-activedescendant");
          active = -1;
        };
        const paint = (matches) => {
          list.replaceChildren();
          matches.forEach((choice, index) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "homework-result";
            button.id = "homework-result-" + index;
            button.setAttribute("role", "option");
            button.setAttribute("aria-selected", String(index === active));
            const title = document.createElement("strong");
            title.textContent = choice.title;
            const meta = document.createElement("span");
            meta.textContent = choice.unit === choice.title ? choice.author : choice.author + " · " + choice.unit;
            button.append(title, meta);
            button.addEventListener("mousedown", (event) => event.preventDefault());
            button.addEventListener("click", () => choose(choice));
            list.append(button);
          });
          list.hidden = matches.length === 0;
          input.setAttribute("aria-expanded", String(matches.length > 0));
        };
        let current = [];
        const choose = (choice) => {
          target.value = choice.value;
          input.value = choice.unit === choice.title ? choice.title : choice.title + " — " + choice.unit;
          status.textContent = "Selected: " + choice.title + " · " + choice.author;
          close();
        };
        let searchSequence = 0;
        const search = async () => {
          target.value = "";
          status.textContent = "";
          const query = input.value.trim();
          const sequence = ++searchSequence;
          if (!query) { current = []; paint(current); return; }
          try {
            const response = await fetch("/api/catalogue-search?q=" + encodeURIComponent(query), { credentials: "same-origin" });
            const data = await response.json();
            if (sequence !== searchSequence) return;
            current = Array.isArray(data.results) ? data.results : [];
            if (!current.length) status.textContent = "No matching text.";
          } catch {
            if (sequence !== searchSequence) return;
            current = [];
            status.textContent = "Search is unavailable. Try again.";
          }
          active = -1;
          paint(current);
        };
        input.addEventListener("input", search);
        input.addEventListener("focus", () => { if (input.value.trim()) search(); });
        input.addEventListener("keydown", (event) => {
          if (event.key === "Escape") { close(); return; }
          if (!current.length) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            active = event.key === "ArrowDown" ? Math.min(current.length - 1, active + 1) : Math.max(0, active - 1);
            paint(current);
            const selected = list.querySelector('[aria-selected="true"]');
            if (selected) input.setAttribute("aria-activedescendant", selected.id);
            return;
          }
          if (event.key === "Enter" && active >= 0) {
            event.preventDefault();
            choose(current[active]);
          }
        });
        form.addEventListener("submit", (event) => {
          if (!target.value) {
            event.preventDefault();
            status.textContent = "Choose a text from the results first.";
            input.focus();
            return;
          }
          if (form.dataset.submitting === "1") {
            event.preventDefault();
            return;
          }
          form.dataset.submitting = "1";
          const submit = form.querySelector('button[type="submit"]');
          if (submit) {
            submit.disabled = true;
            submit.textContent = "Setting…";
          }
        });
        document.addEventListener("click", (event) => {
          if (!event.target.closest(".homework-picker")) close();
        });
      })();
    </script>
  </section>
  <script>
    (() => {
      const button = document.querySelector("[data-console-refresh]");
      const key = "jollimo.console.scroll";
      const saved = sessionStorage.getItem(key);
      if (saved) {
        sessionStorage.removeItem(key);
        requestAnimationFrame(() => window.scrollTo(0, Number(saved) || 0));
      }
      const refresh = () => {
        sessionStorage.setItem(key, String(window.scrollY));
        window.location.reload();
      };
      button?.addEventListener("click", refresh);
    })();
  </script>`;
}

function homeworkList(context = {}) {
  const rows = context.assignments || [];
  const chosen = context.chosen || null;
  if (!chosen) return "";
  if (!rows.length) {
    return `<section class="card console-plan-card console-plan-empty">
      <div class="console-panel-head"><div><p class="k">The reading plan</p><h2>No text is set yet.</h2></div></div>
      <p>Choose a text in the panel and it appears on every reader's page.</p>
    </section>`;
  }
  const items = rows
    .map((row) => {
      const due = row.due_on ? new Date(row.due_on).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "no date";
      const pct = row.total ? Math.round((row.started / row.total) * 100) : 0;
      const book = (context.catalogue || []).find((item) => item.slug === row.book);
      const bookTitle = book?.title || row.book;
      const subtitle = String(bookTitle || "").toLowerCase() === String(row.unit || "").trim().toLowerCase() ? (book?.author || "") : bookTitle;
      const href = catalogueReaderHref(context.catalogue || [], row.book, row.unit, row.unit_key);
      return `<tr>
        <td class="who" data-label=""><a class="name-link" href="${href}" target="_blank" rel="noopener" title="Open this text"><span class="name">${esc(row.unit)}</span></a>${subtitle ? `<span class="small">${esc(subtitle)}</span>` : ""}</td>
        <td data-label="Due">${esc(due)}</td>
        <td data-label="Reading"><div class="hw-bar"><span style="width:${pct}%"></span></div><span class="small">${row.started} of ${row.total} started</span></td>
        <td data-label="Noted">${row.noted}</td>
        <td data-label="">
          <form method="post" action="/api/assign-archive">
            <input type="hidden" name="id" value="${esc(row.id)}">
            <input type="hidden" name="section" value="${esc(chosen.id)}">
            <button class="ghost small-act" type="submit">remove</button>
          </form>
        </td>
      </tr>`;
    })
    .join("");
  return `
  <section class="card console-plan-card">
    <div class="console-panel-head"><div><p class="k">The reading plan</p><h2>What the Club is reading.</h2></div><span class="console-panel-count">${rows.length} ${rows.length === 1 ? "text" : "texts"}</span></div>
    <table class="grid homework">
      <thead><tr><th>text</th><th>due</th><th>reading</th><th>noted</th><th><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${items}</tbody>
    </table>
  </section>`;
}

export function assignmentsView(list = []) {
  if (!list.length) return "";
  const rows = list
    .map((item) => {
      const state = item.noted ? "noted" : item.started ? "reading" : "not started";
      const due = item.due ? new Date(item.due).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : "";
      return `<li class="assignment ${state.replace(/\s+/g, "-")}">
        <p class="small">${esc(item.section)}${due ? " · due " + esc(due) : ""}</p>
        <p><a href="${esc(item.readerHref || `/book/${item.book}/1/`)}">${esc(item.unit)}</a></p>
        ${item.note ? `<p class="small">${esc(item.note)}</p>` : ""}
        <p class="small state">${state}</p>
      </li>`;
    })
    .join("");
  return `<section class="card"><h2 class="k">set for you</h2><ul class="assignments">${rows}</ul></section>`;
}


export function passwordView({ error = "", notice = "" } = {}) {
  return `
  <header class="head"><p class="k">your account</p><h1>Change your password.</h1>
  <p class="lede">Your current password proves it is you. Eight characters or more; no other rules.</p></header>
  ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
  ${notice ? `<section class="card"><p>${esc(notice)}</p></section>` : ""}
  <form class="card form" method="post" action="password">
    <label>Current password<input name="current" type="password" autocomplete="current-password" required></label>
    <label>New password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
    <label>Repeat the new password<input name="password2" type="password" minlength="8" autocomplete="new-password" required></label>
    <button class="act" type="submit">Change it</button>
  </form>
  <p class="small"><a href="/console">← back to the console</a></p>`;
}
