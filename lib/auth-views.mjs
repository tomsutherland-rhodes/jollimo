// THE FRONT DOOR'S TRANSACTIONAL PAGES — confirmation, verification and joining a Club after signup.
// They use the same shell and door-card language as the seat-request and password-reset pages.

const esc = (value) => String(value ?? "").replace(/[<>&"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[character]));

export function checkInboxPage({ email = "", sent = true } = {}) {
  const address = email ? esc(email) : "your address";
  return `<main class="shell">
    <header class="head"><p class="k">email confirmation</p><h1>Check your inbox.</h1>
      <p class="lede">We have sent a message to ${address}. If the address is new, the link inside finishes setting up your account. If you already have an account, it reminds you how to sign in. The link works once.</p></header>
    ${sent ? "" : `<section class="card bad"><p>We could not send that email just now. Please try sending a new link in a moment.</p></section>`}
    <p style="text-align:center"><a class="pill" href="/verify-email?email=${esc(encodeURIComponent(email))}">Send a new link</a></p>
    <p class="small" style="text-align:center"><a href="/login">← Back to sign in</a></p>
  </main>`;
}

export function verifyLandingPage({ email = "", error = "", sent = false } = {}) {
  const heading = sent ? "Check your inbox." : "Confirm your email.";
  const lede = sent
    ? `If that account still needs confirming, a fresh single-use link is on its way${email ? ` to ${esc(email)}` : ""}.`
    : "Enter the address you signed up with and we will send a fresh single-use link. The link works once and expires in 24 hours.";
  return `<main class="shell">
    <header class="head"><p class="k">email confirmation</p><h1>${heading}</h1>
      <p class="lede">${lede}</p></header>
    ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
    <section class="door-card" style="max-width:560px;margin:0 auto">
      <form method="post" action="/verify-email" class="form door-form">
        <label class="door-field"><span>Email</span>
          <input name="email" type="email" maxlength="254" autocomplete="email" value="${esc(email)}" placeholder="you@example.com" required>
        </label>
        <button class="act door-submit" type="submit">${sent ? "Send another link" : "Send the link"}</button>
      </form>
      <p class="door-help">For your privacy, we answer the same way whether or not the address has an account.</p>
    </section>
    <p class="small" style="text-align:center"><a href="/login">← Back to sign in</a></p>
  </main>`;
}

export function verifyConfirmPage({ token = "", email = "", error = "" } = {}) {
  return `<main class="shell">
    <header class="head"><p class="k">email confirmation</p><h1>Confirm your email.</h1>
      <p class="lede">Confirm this address${email ? ` (${esc(email)})` : ""}, then choose the password you will use to sign in.</p></header>
    ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
    <section class="door-card" style="max-width:560px;margin:0 auto">
      <form method="post" action="/verify-email" class="form door-form">
        <input type="hidden" name="token" value="${esc(token)}">
        <button class="act door-submit" type="submit">Confirm my email</button>
      </form>
      <p class="door-help">Confirming proves the address is yours. You will choose your own password on the next screen.</p>
    </section>
    <p class="small" style="text-align:center"><a href="/login">← Back to sign in</a></p>
  </main>`;
}

export function verifiedPage() {
  return `<main class="shell">
    <header class="head"><p class="k">email confirmation</p><h1>Email confirmed.</h1>
      <p class="lede">Your address is confirmed. Sign in with your email and the password you chose to begin.</p></header>
    <p style="text-align:center"><a class="pill" href="/login">Sign in</a></p>
  </main>`;
}

export function operatorTotpEnrollPage({ secret = "", otpauth = "", error = "" } = {}) {
  return `<main class="shell">
    <header class="head"><p class="k">operator security</p><h1>Set up two-factor sign-in.</h1>
      <p class="lede">Operator accounts must use an authenticator code. Add this setup key to your authenticator app, then enter the six-digit code it shows. The key is shown only on this page.</p></header>
    ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
    <section class="door-card" style="max-width:620px;margin:0 auto">
      <p class="small">Setup key</p>
      <p class="code" style="word-break:break-all;font-size:18px">${esc(secret)}</p>
      <p class="small">In an authenticator app, choose “Enter a setup key”, paste this key, and pick time-based. Or use this link on a phone: <code style="word-break:break-all">${esc(otpauth)}</code></p>
      <form method="post" action="/operator-2fa" class="form door-form">
        <label class="door-field"><span>Six-digit code</span><input name="totp" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label>
        <button class="act door-submit" type="submit">Confirm and finish sign-in</button>
      </form>
      <p class="door-help">The setup key expires in ten minutes. If it does, sign in again to get a new one.</p>
    </section>
  </main>`;
}

export function joinClubPage({ error = "", notice = "" } = {}) {
  return `<main class="shell">
    <header class="head"><p class="k">join a club</p><h1>Join your Club.</h1>
      <p class="lede">Enter the club code your club lead shared. You keep your account, your pen name, and your reading — this just adds you to the Club.</p></header>
    ${error ? `<section class="card bad"><p>${esc(error)}</p></section>` : ""}
    ${notice ? `<section class="card"><p>${esc(notice)}</p></section>` : ""}
    <section class="door-card" style="max-width:560px;margin:0 auto">
      <form method="post" action="/class-join" class="form door-form">
        <label class="door-field"><span>Club code</span>
          <input name="classCode" maxlength="6" autocomplete="off" placeholder="ABC123" style="text-transform:uppercase" required>
        </label>
        <button class="act door-submit" type="submit">Join the Club</button>
      </form>
      <p class="door-help">Your club lead can give you the six-character code.</p>
    </section>
    <p class="small" style="text-align:center"><a href="/home">← Back to your reading</a></p>
  </main>`;
}
