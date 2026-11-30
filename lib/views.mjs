// THE DOOR — PAGES.
//
// Server-rendered, no client framework. The reading page is the one place with script, and it does three things: credit
// active seconds while the page is visible, offer an anchored note, and nothing else.

export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const notice = (text, kind = "") =>
  `<section class="card ${kind}"><p>${esc(text)}</p></section>`;

export function loginView(error, { insecure }) {
  return `
  <header class="head">
    <p class="k">the door</p>
    <h1>Six digits, and a password.</h1>
    <p class="lede">We do not ask for your name, your email or your student number. Your teacher gives you the class code and your six digits.</p>
  </header>
  ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
  <form class="card form" method="post" action="login">
    <label>Your six digits<input name="code" inputmode="numeric" autocomplete="username" pattern="[0-9]{5,6}" maxlength="6" required></label>
    <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
    <button class="act" type="submit">Sign in</button>
  </form>
  <p class="small">First time here? Ask your teacher for a joining token. Then tap <a href="enrol">Enrol</a>.
  Are you a teacher? <a href="/login?teacher=1">Sign in with your own account.</a></p>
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
    <h1>A token from your teacher, once.</h1>
    <p class="lede">The token works one time only. It expires after thirty minutes. Then you will have your own six digits and a password.</p>
  </header>
  ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
  <form class="card form" method="post" action="enrol">
    <label>Token<input name="token" maxlength="6" required style="text-transform:uppercase" autocomplete="off"></label>
    <label>Choose six digits<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>
    <label>Choose a password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
    <label>And again<input name="password2" type="password" minlength="8" autocomplete="new-password" required></label>
    <button class="act" type="submit">Enrol</button>
  </form>
  <p class="small">Use at least eight characters. You do not need capital letters or symbols. A short phrase is easy to remember.</p>`;
}

export const heldView = () => `
  <header class="head"><p class="k">second device</p><h1>This device is held.</h1></header>
  ${notice("Your account is open on another device. Your code is correct. Your other device still works. Ask your teacher to release this device.")}`;

export function readView(unit, leaf, data, state, units) {
  const total = data.blocks.length;
  const pct = Math.round((state.gained / state.required) * 100);
  return `
  <header class="head read">
    <p class="k">reading · ${esc(unit)} · <a href="profile" style="color:inherit">your reading</a> · <a href="/" style="color:inherit">the books</a></p>
    <h1>${esc(unit)}</h1>
    <p class="lede">${state.cleared} of ${total} blocks finished · ${pct}% of this chapter · about ${Math.ceil(state.remaining / 60)} minutes left</p>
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
  <script>
  (() => {
    const article = document.querySelector(".leaf");
    const unit = article.dataset.unit, leaf = Number(article.dataset.leaf);
    let visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
    const send = async () => {
      if (!visibleSince) return;
      const elapsed = (Date.now() - visibleSince) / 1000;
      visibleSince = Date.now();
      if (elapsed < 1) return;
      try {
        await fetch("/api/beat", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ unit, leaf: String(leaf), elapsed: String(elapsed) }) });
      } catch {}
    };
    setInterval(send, 5000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") { send(); visibleSince = 0; }
      else visibleSince = Date.now();
    });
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

export function consoleView(rows, held = 0, context = {}) {
  const sections = context.sections || [];
  const chosen = context.chosen || null;
  const switcher = sections.length
    ? `<nav class="sections">${sections
        .map(
          (section) =>
            `<a class="pill${chosen && section.id === chosen.id ? " on" : ""}" href="console?section=${esc(section.id)}">${esc(section.name)}</a>`,
        )
        .join("")}<a class="pill link" href="tokens${chosen ? `?section=${esc(chosen.id)}` : ""}">make slips →</a></nav>`
    : `<nav class="sections"><span class="pill">no class yet</span></nav>`;

  if (!sections.length) {
    return `
  <header class="head"><p class="k">console · teacher</p><h1>Let's make your first class.</h1>
  <p class="lede">A class is one group of pupils. After you make it, you can give each pupil a slip. This page then shows what they read.</p></header>
  ${newSectionCard()}`;
  }
  const classCode = context.classCode || "";
  if (classCode) {
    return `
  <header class="head"><p class="k">console · teacher</p><h1>Is the class reading?</h1>
  <p class="lede">You see codes only. The list that connects codes to names stays on your computer. Nothing here is a grade.</p></header>
  <section class="card class-code">
    <p class="k">the class code — read it to the class</p>
    <p class="code-value">${esc(classCode)}</p>
    <p class="small">Pupils go to jollimo.com/login. They choose “Join a class for the first time”. They type this code, then their six digits, then a password. The list that connects numbers to names stays with you, offline.</p>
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
            `<a class="pill${chosen && section.id === chosen.id ? " on" : ""}" href="console?section=${esc(section.id)}">${esc(section.name)}</a>`,
        )
        .join("")}<a class="pill link" href="tokens${chosen ? `?section=${esc(chosen.id)}` : ""}">make slips →</a></nav>`
    : `<nav class="sections"><span class="pill">no class yet</span></nav>`;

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
    <p class="k">console · teacher</p>
    <h1>Is the class reading?</h1>
    <p class="lede">You see codes only. The list that connects codes to names stays on your computer. Nothing here is a grade.</p>
    ${switcher}
    <p class="strip">${strip || "<span class='pill'>no pupils yet</span>"}<a class="pill link" href="social">class board →</a><a class="pill link" href="telemetry">telemetry →</a></p>
    ${held ? `<form method="post" action="/console/release" class="release">
      <span class="pill">${held} device${held === 1 ? "" : "s"} held</span>
      <button class="act small-act" type="submit">Release them</button>
      <span class="small">A held device is a second phone the account has tried to use while another was live. Releasing admits it; nobody is thrown out.</span>
    </form>` : ""}
  </header>
  <table class="grid">
    <thead><tr><th>code</th><th>reading now</th><th>progress</th><th>time left</th><th>notes</th><th>last seen</th></tr></thead>
    <tbody>
    ${worst.map((r) => `
      <tr class="${r.flags.length ? "flag" : ""}">
        <td><a href="reader?id=${esc(r.id)}">${esc(r.code)}</a>${r.penName ? `<span class="pen">${esc(r.penName)}</span>` : ""}</td>
        <td>${esc(r.current?.state || "not started")}${r.current ? ` · ${esc(r.current.unit)}` : ""}</td>
        <td class="pos"><span style="width:${Math.round((r.current?.pos || 0) * 100)}%"></span></td>
        <td>${r.minutes > 0 ? r.minutes + " min" : "—"}</td>
        <td>${r.notes}</td>
        <td>${r.at ? esc(r.at.slice(11, 16)) : "—"}</td>
      </tr>`).join("")}
    </tbody>
  </table>
  <p class="small">A flag means a reader has cleared a chapter's blocks but has not anchored a note — the reading gate, not a punishment.</p>`;
}

export function readerView(code, units, notes, shelf = [], readerId = "") {
  return `
  <header class="head">
    <p class="k">reader ${esc(code)}</p>
    <h1>What this reader has done.</h1>
    <p class="lede">Capture, not judgement: states, blocks cleared, and what they said about the lines.</p>
  </header>
  <table class="grid">
    <thead><tr><th>chapter</th><th>state</th><th>blocks</th><th>minutes left</th></tr></thead>
    <tbody>
    ${units.map((s) => `<tr><td>${esc(s.unit)}</td><td>${esc(s.state)}</td><td>${s.cleared}/${s.leaves}</td><td>${Math.ceil(s.remaining / 60)}</td></tr>`).join("")}
    </tbody>
  </table>
  ${shelf.length ? `<h2 class="k">books read on the shelf</h2>
  <table class="grid shelf-books">
    <thead><tr><th>book</th><th>chapters opened</th><th>progress</th><th>minutes</th></tr></thead>
    <tbody>
    ${shelf.map((book) => `<tr><td>${esc(book.title)}</td><td>${book.chapters}</td><td>${Math.round(book.progress * 100)}%</td><td>${book.minutes}</td></tr>`).join("")}
    </tbody>
  </table>` : ""}
    <section class="card danger">
    <h2 class="k">remove this reader's data</h2>
    <p class="small">This deletes every reading record and note this pupil has, when they or their guardian asks. You cannot undo it. You will see what was deleted.</p>
    <form method="post" action="delete-reading" class="form tight">
      <input type="hidden" name="account" value="${esc(readerId)}">
      <label class="check"><input type="checkbox" name="confirm" value="yes" required> Yes, delete ${esc(code)}'s reading and notes</label>
      <button class="act danger" type="submit">Delete</button>
    </form>
  </section>
<h2 class="k">notes and the lines they are on</h2>
  ${notes.length ? notes.map((n) => `<blockquote class="note"><p class="q">“${esc(n.quote)}”</p><p>${esc(n.body)}</p><p class="small">${esc(n.tag)}${n.where ? ` · ${esc(n.where)}` : ""}</p></blockquote>`).join("") : "<p class='small'>No notes yet.</p>"}`;
}


/** The teacher still needs "one action, forty slips": generate the whole section at once, print once. */
export function tokensView({ sections, chosen, issued, existing }) {
  const live = (existing || []).filter((token) => !token.used_at);
  return `
  <header class="head">
    <p class="k">enrolment · ${esc(chosen ? chosen.name : "no section")}</p>
    <h1>${issued.length ? "Hand one slip to each pupil." : "Issue the section's tokens."}</h1>
    <p class="lede">Each code works once and expires in 36 hours. The pupil then chooses their own six digits and password.</p>
  </header>
  ${sections.length > 1 ? `<nav class="sections">${sections.map((section) => `<a class="pill${chosen && section.id === chosen.id ? " on" : ""}" href="tokens?section=${esc(section.id)}">${esc(section.name)}</a>`).join("")}</nav>` : ""}
  ${issued.length ? `<section class="card"><h2 class="k">just issued</h2><ul class="codes">${issued.map((code) => `<li>${esc(code)}</li>`).join("")}</ul><p class="small">Write these on slips, or show them once on the projector. They are not stored in readable form — this is the only time they are shown.</p></section>` : ""}
  <form class="card form" method="post" action="tokens${chosen ? `?section=${esc(chosen.id)}` : ""}">
    <label>How many pupils?<input name="count" type="number" min="1" max="60" value="10" required></label>
    <button class="act" type="submit">Generate</button>
  </form>
  <p class="small">${live.length} unused token${live.length === 1 ? "" : "s"} in this section. ${(existing || []).length - live.length} already used.</p>
  <p class="small"><a href="console">← back to the console</a></p>`;
}


/** ONE FRONT DOOR. Two doors on one page: a student, a teacher; sign in or make an account; both explained in a line. */
export function frontView(error, { insecure } = {}) {
  return `
  <header class="head">
    <span class="lockup"><svg width="30" height="30" viewBox="0 0 52 52" fill="none" aria-hidden="true"><rect x="2" y="2" width="48" height="48" rx="13" fill="#4c1d95"/><path d="M31 12v20a5 5 0 0 1-10 0" stroke="#f8f5ee" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M31 12h7v9l-3.5-2.6L31 21z" fill="#f8f5ee"/></svg><strong style="font-size:19px;letter-spacing:-.02em">jollimo.</strong></span>
    <h1>Reading, and what you noticed.</h1>
    <p class="lede">One place to read a book. One place to write what you notice. Your teacher gives you the class code. You choose your six digits and your password.</p>
  </header>
  ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}

  <section class="card">
    <h2 class="k">I am a student</h2>
    <form method="post" action="login" class="form tight">
      <label>Your code<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="username" required></label>
      <label>Your password<input name="password" type="password" autocomplete="current-password" required></label>
      <button class="act" type="submit">Sign in</button>
    </form>
    <p class="small">First time? Your teacher reads out a class code. You choose your own six digits and a password.</p>
    <details open>
      <summary class="small">Join a class for the first time</summary>
      <form method="post" action="class-join" class="form tight">
        <label>Class code<input name="classCode" maxlength="6" style="text-transform:uppercase" required></label>
        <label>Your six digits
          <input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required>
          <span class="hint">The six digits you already use in this class. Not your name, not your student number — and this is the only thing that identifies you here.</span>
        </label>
        <p class="small">No number yet? <a href="#" onclick="event.preventDefault();this.closest('form').querySelector('input[name=code]').value=String(Math.floor(100000+Math.random()*900000))">make one up</a></p>
        <label>Choose a password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
        <label>And again<input name="password2" type="password" minlength="8" autocomplete="new-password" required></label>
        <label>Your pen name
          <input name="penName" maxlength="24" autocomplete="off" required>
          <span class="hint">What you would sign a note with. Do not use your real name. Your teacher sees it, and if you share a note your class sees it too. <a href="#" onclick="event.preventDefault();const f=this.closest('form').querySelector('input[name=penName]');const a=['Unquiet','Salt','Pale','Winter','Quiet','Grey','Feral','Candle'];const n=['Lamp','Watchman','Harbour','Ink','Fog','Fen','Bell','Compass','Margin'];f.value=a[Math.random()*a.length|0]+' '+n[Math.random()*n.length|0];return false;">suggest one</a></span>
        </label>
        <label class="check"><input type="checkbox" name="consent" value="yes" required> I have read <a href="privacy" target="_blank">what Jollimo keeps</a>, and I am allowed to use it</label>
        <button class="act" type="submit">Join</button>
      </form>
    </details>
    <details>
      <summary class="small">I have a slip from my teacher</summary>
      <form method="post" action="join" class="form tight">
        <label>Code from the slip<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>
        <label>Token from the slip<input name="token" maxlength="6" style="text-transform:uppercase" required></label>
        <label>Choose a password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
        <label>And again<input name="password2" type="password" minlength="8" autocomplete="new-password" required></label>
        <button class="act" type="submit">Join</button>
      </form>
    </details>
  </section>

  <section class="card">
    <h2 class="k">I am a teacher</h2>
    <form method="post" action="login" class="form tight">
      <input type="hidden" name="who" value="teacher">
      <label>Your email<input name="email" type="email" autocomplete="username" required></label>
      <label>Your password<input name="password" type="password" autocomplete="current-password" required></label>
      <button class="act" type="submit">Sign in</button>
    </form>
    <p class="small">New here? Making an account takes a moment, and then you can make a class.</p>
    <details>
      <summary class="small">Create a teacher account</summary>
      <form method="post" action="signup" class="form tight">
        <label>Your email<input name="email" type="email" autocomplete="username" required></label>
        <label>Choose a password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
        <label>And again<input name="password2" type="password" minlength="8" autocomplete="new-password" required></label>
        <button class="act" type="submit">Create account</button>
      </form>
    </details>
  </section>
  ${insecure ? `<p class="small warn">Local development: cookies are not marked Secure on plain http.</p>` : ""}`;
}

export const joinView = (error) => `
  <header class="head"><p class="k">join a class</p><h1>Your slip has two things on it.</h1>
  <p class="lede">The code tells the door it is you; the token tells it which class. Then you choose a password only you know.</p></header>
  ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
  <form class="card form" method="post" action="join">
    <label>Code from the slip<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>
    <label>Token from the slip<input name="token" maxlength="6" style="text-transform:uppercase" required></label>
    <label>Choose a password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
    <label>And again<input name="password2" type="password" minlength="8" autocomplete="new-password" required></label>
    <button class="act" type="submit">Join</button>
  </form>
  <p class="small"><a href="login">← back to the front door</a></p>`;

/** Slips: one row per pupil, printable, with a blank for the password. The teacher keeps a copy; that is the mapping. */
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
    <p class="k">slips · ${esc(chosen ? chosen.name : "no class yet")}</p>
    <h1>One slip for each pupil.</h1>
    <p class="lede">The code is theirs alone; the token says which class. Print this page, cut it up, and keep a copy — that copy is how you know which child a code belongs to.</p>
  </header>
  ${sections.length > 1 ? `<nav class="sections">${sections.map((section) => `<a class="pill${chosen && section.id === chosen.id ? " on" : ""}" href="slips?section=${esc(section.id)}">${esc(section.name)}</a>`).join("")}</nav>` : ""}
  ${issued.length ? `<section class="card"><p><strong>${issued.length} new slip${issued.length === 1 ? "" : "s"}.</strong> Print this page now — the tokens below are shown once and cannot be recovered.</p></section>` : ""}
  <form class="card form" method="post" action="slips${chosen ? `?section=${esc(chosen.id)}` : ""}">
    <label>How many pupils?<input name="count" type="number" min="1" max="60" value="10" required></label>
    <button class="act" type="submit">Make slips</button>
  </form>
  ${rows ? `<table class="grid slips"><thead><tr><th>code</th><th>token</th><th>password (pupil fills in)</th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="small">No slips yet.</p>`}
  <p class="small"><a href="console${chosen ? `?section=${esc(chosen.id)}` : ""}">← back to the class</a></p>`;
}

export const newSectionCard = (error) => `
  ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
  <section class="card">
    <h2 class="k">make your first class</h2>
    <p class="small">A class is a section of your timetable. Pupils join it with a slip; you see only yours.</p>
    <form method="post" action="sections" class="form tight">
      <label>Class name<input name="name" placeholder="Year 12 · Section A" maxlength="60" required></label>
      <button class="act" type="submit">Create class</button>
    </form>
  </section>`;


/** THE PUPIL'S OWN PAGE. Their reading, their notes count, where to carry on — and no comparison with anyone else. */
export function profileView(books, code, notes = [], penName = "") {
  const rows = books
    .map(
      (book) => `
    <li class="profile-book">
      <div class="pb-head">
        <a href="${esc(book.continueAt)}">${esc(book.title)}</a>
        <span class="pb-pct">${Math.round(book.progress * 100)}%</span>
      </div>
      <div class="pb-bar"><span style="width:${Math.min(100, Math.round(book.progress * 100))}%"></span></div>
      <p class="pb-meta">${book.chaptersStarted} chapter${book.chaptersStarted === 1 ? "" : "s"} opened · ${book.minutes < 1 ? "under a minute" : book.minutes + " minute" + (book.minutes === 1 ? "" : "s")} · ${book.notes} note${book.notes === 1 ? "" : "s"}</p>
    </li>`,
    )
    .join("");

  return `
  <header class="head">
    <p class="k">your reading${penName ? " · " + esc(penName) : ""} · code ${esc(code)}</p>
    <h1>What you have read.</h1>
    <p class="lede">Only you and your teacher can see this page. There is no score and no rank. It is a bookmark, not a grade. If you share a note, that note goes to your class wall — the rest stays private.</p>
  </header>
  ${books.length ? `<ul class="profile-list">${rows}</ul>` : `<section class="card"><p>Nothing yet. Open a book and read a few blocks — this page fills in as you go.</p></section>`}
  ${notes.length ? `<section class="card">
    <h2 class="k">your notes</h2>
    <ul class="own-notes">
      ${notes.map((note) => `<li>
        <p class="on-quote">${note.quote ? `“${esc(note.quote)}”` : esc(note.book)}</p>
        <p>${esc(note.body)}</p>
        <p class="on-where">${esc(note.book)}${note.unit ? " · " + esc(note.unit) : ""}</p>
      </li>`).join("")}
    </ul>
  </section>` : ""}
  ${deleteControl()}
  <p class="small"><a href="/">← the shelf</a> · <a href="privacy">privacy</a> · <a href="#" class="profile-print" onclick="window.print();return false;">save this page as PDF</a> · <a href="logout">sign out</a></p>`;
}


/** WHAT IS KEPT, IN PLAIN WORDS. Short because it must be true, not because it is a legal form. */
export function privacyView() {
  return `
  <header class="head">
    <p class="k">privacy</p>
    <h1>What Jollimo keeps.</h1>
    <p class="lede">Reading is personal. This page says what we keep. It also says how to remove it.</p>
  </header>
  <section class="card">
    <h2 class="k">what is stored</h2>
    <ul>
      <li><strong>Your six digits</strong> — as a scrambled code. Nobody can turn it back into your digits.</li>
      <li><strong>Your password</strong> — stored in a form nobody can read. It cannot be recovered. It can only be reset.</li>
      <li><strong>What you read</strong> — the book, the chapter, the block, and how many seconds you spent there.</li>
      <li><strong>Your notes</strong> — the words you typed, and the line of the book you anchored them to. A note is private unless you tick <em>share with the class</em>.</li>
      <li><strong>Messages you post in a book room</strong> — the words, the book, and the time. Rooms are for talking about one book with your class.</li>
    </ul>
  </section>
  <section class="card">
    <h2 class="k">what is not stored</h2>
    <p>No name, no email, no student number, no school, no marks, no grades, no photographs. Your six digits are chosen by you and are not derived from anything the school holds.</p>
  </section>
  <section class="card">
    <h2 class="k">who can see what</h2>
    <ul>
      <li><strong>Your reading progress</strong> — you and your teacher.</li>
      <li><strong>A private note</strong> — you and your teacher.</li>
      <li><strong>A shared note</strong> — you, your class, and your teacher. Your class sees the pen name you chose. The site never asks for your real name, but it cannot check the name you type, so please do not type it.</li>
      <li><strong>A message in a book room</strong> — your class and your teacher. The teacher can remove any message.</li>
      <li><strong>Your real name</strong> — nobody on this site has it.</li>
    </ul>
  </section>
  <section class="card">
    <h2 class="k">what a leak could reveal — and could not</h2>
    <p>Suppose someone published this database tomorrow. It would show that some numbers read some books and wrote some notes. It would not show who the numbers belong to. Your teacher keeps the list that connects numbers to names on their own computer. This site cannot see that list. That is the point of the design: the names stay with the pupils, not on the internet.</p>
  </section>
  <section class="card">
    <h2 class="k">sharing is your choice</h2>
    <p><em>Share with the class</em> means exactly that: that one note appears on the class wall for this book, with your pen name. You can share one note and keep the next one private. Nothing is shared by default.</p>
  </section>
  <section class="card">
    <h2 class="k">how long</h2>
    <p>We keep your records for one school year from the day you join. After that we clear them. You can clear them sooner yourself, from your profile.</p>
  </section>
  <section class="card">
    <h2 class="k">removing it</h2>
    <p>You can delete your reading and your notes from your profile at any time. You do not need to ask. They are removed from the database, not hidden. We show you how many records were deleted. If you also want your account deleted, ask the person who runs Jollimo.</p>
  </section>
  <p class="small"><a href="login">← back</a></p>`;
}

/** WHAT WAS DELETED, IN NUMBERS. A deletion that cannot be reported cannot be proved. */
export function deletedView(counts, whose) {
  return `
  <header class="head">
    <p class="k">deleted</p>
    <h1>That is gone.</h1>
    <p class="lede">Everything this site held about ${esc(whose)} reading has been removed from the database.</p>
  </header>
  <section class="card">
    <p><strong>${counts.reading}</strong> reading record${counts.reading === 1 ? "" : "s"} removed.</p>
    <p><strong>${counts.notes}</strong> note${counts.notes === 1 ? "" : "s"} removed.</p>
    <p class="small">The account itself — your digits and password — remains, so you can read again. Ask for the account to be removed too and it will be.</p>
  </section>
  <p class="small"><a href="login">← back</a></p>`;
}

/** The control itself, on the profile. */
export function deleteControl() {
  return `
  <section class="card danger">
    <h2 class="k">delete my reading</h2>
    <p class="small">This deletes every reading record and every note. You cannot undo it. Your account stays, so you can start again.</p>
    <form method="post" action="delete-my-reading" class="form tight">
      <label class="check"><input type="checkbox" name="confirm" value="yes" required> Yes, delete my reading and notes</label>
      <button class="act danger" type="submit">Delete</button>
    </form>
  </section>`;
}

/** THE TEACHER'S SOCIAL SCREEN: who is reading, what has been shared, what the rooms say. */
export function socialView(board, sharedNotes, messages, sectionName) {
  const rows = board
    .map((row) => `<tr><td>${esc(row.penName)}</td><td>${row.blocks}</td><td>${row.minutes}</td><td>${row.notes}</td></tr>`)
    .join("");
  const notes = sharedNotes
    .map(
      (note) => `<blockquote class="note">
        <p class="q">“${esc(note.quote)}”</p>
        <p>${esc(note.body)}</p>
        <p class="small">${esc(note.where || "")} · ${esc(note.tag || "")}</p>
        <form method="post" action="social-delete" class="inline"><input type="hidden" name="kind" value="note"><input type="hidden" name="id" value="${esc(note.id)}"><button class="ghost" type="submit">remove</button></form>
      </blockquote>`,
    )
    .join("") || "<p class='small'>Nothing shared yet.</p>";
  const chat = messages
    .map(
      (message) => `<p class="chatline"><strong>${esc(message.penName)}</strong> ${esc(message.body)} <span class="small">${esc(message.book || "")}</span>
        <form method="post" action="social-delete" class="inline"><input type="hidden" name="kind" value="chat"><input type="hidden" name="id" value="${esc(message.id)}"><button class="ghost" type="submit">remove</button></form></p>`,
    )
    .join("") || "<p class='small'>No messages yet.</p>";

  return `
  <header class="head"><p class="k">console · teacher</p><h1>What the class is doing.</h1>
  <p class="lede">${esc(sectionName || "your class")} · participation, shared notes and the book rooms. Nothing here is a grade.</p></header>

  <section class="card">
    <h2 class="k">the board · how much, not how good</h2>
    <table class="grid">
      <thead><tr><th>reader</th><th>blocks</th><th>minutes</th><th>notes</th></tr></thead>
      <tbody>${rows || "<tr><td colspan='4'>No activity yet.</td></tr>"}</tbody>
    </table>
  </section>

  <section class="card">
    <h2 class="k">shared notes</h2>
    ${notes}
  </section>

  <section class="card">
    <h2 class="k">book rooms</h2>
    ${chat}
  </section>

  <p class="small"><a href="console">← the console</a></p>`;
}
