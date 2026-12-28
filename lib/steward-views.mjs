// THE SEAT REQUEST AND THE CLAIM — public pages, built with the door's own form language.
const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));

export function requestSeatPage({ error = "", done = false } = {}) {
  if (done) {
    return `<main class="shell">
      <header class="head"><p class="k">club lead seat</p><h1>Asked.</h1>
      <p class="lede">Tom reads every request himself. If the seat is made, you will receive a single-use link to set your own password. Nothing exists until then.</p></header>
      <p class="small"><a href="/login">← Back to the front door</a></p>
    </main>`;
  }
  return `<main class="shell">
    <header class="head"><p class="k">club lead seat</p><h1>Ask for a seat.</h1>
    <p class="lede">A club lead runs one reading group: invites readers, sees the club, and keeps the discussion safe. Seats are made by hand, not by sign-up. Leave a message and Tom will reply.</p></header>
    ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
    <section class="door-card" style="max-width:560px;margin:0 auto">
      <form method="post" action="/steward-request" class="form door-form">
        <label class="door-field"><span>Your name</span>
          <input name="name" maxlength="80" autocomplete="name" placeholder="Your name" required>
        </label>
        <label class="door-field"><span>Email</span>
          <input name="contact" type="email" maxlength="160" autocomplete="email" placeholder="you@example.com" required>
          <em>Only used to reply to this request.</em>
        </label>
        <label class="door-field"><span>Group or class</span>
          <input name="context" maxlength="160" placeholder="Where you meet, and what you read">
        </label>
        <label class="door-field"><span>Message</span>
          <textarea name="message" rows="4" maxlength="800" placeholder="What would you use a reading group for?"></textarea>
        </label>
        <button class="act door-submit" type="submit">Send the request</button>
      </form>
      <p class="door-help">A request creates no account. If a seat is made, you get a one-time link and choose your own password.</p>
    </section>
    <p class="small" style="text-align:center"><a href="/login">← Back to the front door</a></p>
  </main>`;
}

export function claimPage({ token, error = "" } = {}) {
  return `<main class="shell">
    <header class="head"><p class="k">club lead seat</p><h1>Set your password.</h1>
    <p class="lede">This link works once. After this, you sign in with your email and the password you choose now.</p></header>
    ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
    <section class="door-card" style="max-width:560px;margin:0 auto">
      <form method="post" action="/claim" class="form door-form">
        <input type="hidden" name="token" value="${esc(token)}">
        <label class="door-field"><span>Choose a password</span>
          <input name="password" type="password" minlength="8" autocomplete="new-password" placeholder="Eight characters or more" required>
        </label>
        <label class="door-field"><span>Repeat it</span>
          <input name="password2" type="password" minlength="8" autocomplete="new-password" required>
        </label>
        <button class="act door-submit" type="submit">Open my seat</button>
      </form>
    </section>
    <p class="small" style="text-align:center"><a href="/login">← Back to the front door</a></p>
  </main>`;
}

export function claimDonePage() {
  return `<main class="shell">
    <header class="head"><p class="k">club lead seat</p><h1>Your seat is open.</h1>
    <p class="lede">Sign in with your email and the password you just chose — the club lead sign-in, not the six-digit reader door.</p></header>
    <p style="text-align:center"><a class="pill" href="/login?as=lead">Sign in as club lead</a></p>
  </main>`;
}

export function forgotPage({ error = "", done = false } = {}) {
  if (done) {
    return `<main class="shell">
      <header class="head"><p class="k">club lead sign-in</p><h1>Check your inbox.</h1>
      <p class="lede">If that address has a club lead account, a single-use reset link is on its way. It expires in an hour. Open it on this device to choose a new password.</p></header>
      <p class="small" style="text-align:center"><a href="/login?as=lead">← Back to the club lead sign-in</a></p>
    </main>`;
  }
  return `<main class="shell">
    <header class="head"><p class="k">club lead sign-in</p><h1>Forgot your password?</h1>
    <p class="lede">Tell us the email you sign in with. We will send a single-use link to set a new password. Readers do not need this — ask your club lead for a new code instead.</p></header>
    ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
    <section class="door-card" style="max-width:560px;margin:0 auto">
      <form method="post" action="/forgot" class="form door-form">
        <label class="door-field"><span>Email</span>
          <input name="email" type="email" maxlength="160" autocomplete="email" placeholder="you@example.com" required>
        </label>
        <button class="act door-submit" type="submit">Send the reset link</button>
      </form>
      <p class="door-help">For your privacy, we say the same thing whether or not the address has an account.</p>
    </section>
    <p class="small" style="text-align:center"><a href="/login?as=lead">← Back to the club lead sign-in</a></p>
  </main>`;
}

export function resetPage({ token, error = "" } = {}) {
  return `<main class="shell">
    <header class="head"><p class="k">club lead sign-in</p><h1>Choose a new password.</h1>
    <p class="lede">This link works once. After this, sign in with your email and the new password. You will be signed out everywhere else.</p></header>
    ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
    <section class="door-card" style="max-width:560px;margin:0 auto">
      <form method="post" action="/reset" class="form door-form">
        <input type="hidden" name="token" value="${esc(token)}">
        <label class="door-field"><span>New password</span>
          <input name="password" type="password" minlength="8" autocomplete="new-password" placeholder="Eight characters or more" required>
        </label>
        <label class="door-field"><span>Repeat it</span>
          <input name="password2" type="password" minlength="8" autocomplete="new-password" required>
        </label>
        <button class="act door-submit" type="submit">Set the new password</button>
      </form>
    </section>
    <p class="small" style="text-align:center"><a href="/login?as=lead">← Back to the club lead sign-in</a></p>
  </main>`;
}

export function resetDonePage() {
  return `<main class="shell">
    <header class="head"><p class="k">club lead sign-in</p><h1>Password changed.</h1>
    <p class="lede">Sign in with your email and the new password. Any other device that was signed in has been signed out.</p></header>
    <p style="text-align:center"><a class="pill" href="/login?as=lead">Sign in as club lead</a></p>
  </main>`;
}

export function forgotUnavailablePage() {
  return `<main class="shell">
    <header class="head"><p class="k">club lead sign-in</p><h1>Email reset is not set up yet.</h1>
    <p class="lede">This deployment cannot send email just yet, so we cannot post you a reset link. Message the operator and they will help you back in.</p></header>
    <p style="text-align:center"><a class="pill" href="/steward-request">Message the operator</a></p>
    <p class="small" style="text-align:center"><a href="/login?as=lead">← Back to the club lead sign-in</a></p>
  </main>`;
}
