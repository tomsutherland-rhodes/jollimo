// THE SEAT REQUEST AND THE CLAIM — public pages, no account behind them.
const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));

export function requestSeatPage({ error = "", done = false } = {}) {
  if (done) {
    return `<main class="shell"><header><p class="k">steward seat</p><h1>Asked.</h1>
      <p class="lede">Tom reads every request himself. If the seat is made, you will receive a single-use link to set your own password. Nothing exists until then.</p></header>
      <p class="small"><a href="/login">Back to the front door</a></p></main>`;
  }
  return `<main class="shell">
    <header><p class="k">steward seat</p><h1>Ask for a seat.</h1>
    <p class="lede">A steward owns one class: creates readers, sees every club, holds the moderation chair. Seats are made by hand, not by sign-up. Leave a message and Tom will reply.</p></header>
    ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
    <form method="post" action="/steward-request" class="club-form">
      <label class="small">Your name <input name="name" maxlength="80" required placeholder="Your name"></label>
      <label class="small">Email <input name="contact" type="email" maxlength="160" required placeholder="you@school.org"><em>Only used to reply to this request.</em></label>
      <label class="small">School or class <input name="context" maxlength="160" placeholder="Where you teach, and what you teach"></label>
      <label class="small">Message <textarea name="message" rows="4" maxlength="800" placeholder="What would you use a class for?"></textarea></label>
      <button class="act" type="submit">Send the request</button>
    </form>
    <p class="small"><a href="/login">Back to the front door</a></p>
  </main>`;
}

export function claimPage({ token, error = "" } = {}) {
  return `<main class="shell">
    <header><p class="k">steward seat</p><h1>Set your password.</h1>
    <p class="lede">This link works once. After this, you sign in with your email and the password you choose now.</p></header>
    ${error ? `<p class="club-error">${esc(error)}</p>` : ""}
    <form method="post" action="/claim" class="club-form">
      <input type="hidden" name="token" value="${esc(token)}">
      <label class="small">Choose a password <input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
      <label class="small">Repeat it <input name="password2" type="password" minlength="8" autocomplete="new-password" required></label>
      <button class="act" type="submit">Open my seat</button>
    </form>
    <p class="small"><a href="/login">Back to the front door</a></p>
  </main>`;
}

export function claimDonePage() {
  return `<main class="shell"><header><p class="k">steward seat</p><h1>Your seat is open.</h1>
    <p class="lede">Sign in with your email and the password you just chose — the steward door, not the six-digit reader door. Then make your first class and mint reader codes.</p></header>
    <p><a class="pill" href="/login?as=teacher">Sign in as steward</a></p></main>`;
}
