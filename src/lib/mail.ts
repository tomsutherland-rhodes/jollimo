// Outbound mail: one seam, so the app has exactly one place that talks to a provider.
//
// The app had no way to send anything, and the honest consequence was written into the People page:
// "type the address they will use ... Jollimo sends the sign-in link to that inbox" — a promise the
// code could not keep. This is the keeping of it.
//
// ONE FUNCTION, AND IT NEVER THROWS. A letter that could not be sent is a fact the caller has to show
// (an invitation that says "sent" when it was not is worse than one that says why), so the answer is a
// result rather than an exception, and a provider having a bad afternoon cannot take a page down with
// it. The reason words are the ones the page says out loud: not-configured, refused, failed.

export type MailResult =
  | { ok: true; id?: string; providerStatus: number }
  | { ok: false; why: "not-configured" | "refused" | "failed"; detail?: string; providerStatus?: number };

export type MailDiagnostic = {
  configured: boolean;
  endpoint: string | null;
  fromConfigured: boolean;
  mode: "provider" | "dev-outbox" | "unconfigured";
  /** Which variable supplied the key, for a deployment that has one and cannot send. Never the value. */
  keyFrom: "MAIL_API_KEY" | "RESEND_API_KEY" | null;
};

/**
 * The key, under either name it is likely to have.
 *
 * THIS COST THREE WEEKS OF MAIL. The deployment had `RESEND_API_KEY` set on 3 October, in Production,
 * exactly as Resend's own documentation tells you to name it — and this file only ever read
 * `MAIL_API_KEY`, so `mailReady()` was false, every invitation answered "not-configured", and the site
 * said mail was not set up on a deployment that had a working key in it the whole time.
 *
 * A seam that invents its own name for somebody else's credential is a seam that will be misnamed. So it
 * reads either: `MAIL_API_KEY` first for anyone who followed this app's own .env.example, then Resend's
 * name for anyone who followed the provider's. Both, because there is no version of this where a person
 * should have to guess which.
 */
function mailKey(): string {
  return (process.env.MAIL_API_KEY ?? process.env.RESEND_API_KEY ?? "").trim();
}

/** Which of the two names is in play, for the diagnostics panel. */
function keyName(): "MAIL_API_KEY" | "RESEND_API_KEY" | null {
  if (process.env.MAIL_API_KEY?.trim()) return "MAIL_API_KEY";
  if (process.env.RESEND_API_KEY?.trim()) return "RESEND_API_KEY";
  return null;
}

/**
 * Whether the app can send at all.
 *
 * Read on every call rather than at module load, so a test can set it per case and so a deployment that
 * adds the key does not need a code change to notice.
 */
export function mailReady(): boolean {
  if (process.env.JOLLIMO_DEV_MAIL === "outbox") return true;
  return Boolean(mailKey() && process.env.MAIL_FROM?.trim());
}

/** Safe configuration facts for diagnostics; never returns credential values or recipient data. */
export function mailDiagnostic(): MailDiagnostic {
  const outboxMode = process.env.JOLLIMO_DEV_MAIL === "outbox";
  const keyConfigured = Boolean(mailKey());
  const fromConfigured = Boolean(process.env.MAIL_FROM?.trim());
  const ready = keyConfigured && fromConfigured;
  const endpoint = process.env.MAIL_API_URL?.trim() || "https://api.resend.com/emails";

  return {
    configured: outboxMode || ready,
    endpoint: outboxMode || !ready ? null : endpoint,
    fromConfigured,
    mode: outboxMode ? "dev-outbox" : ready ? "provider" : "unconfigured",
    keyFrom: keyName(),
  };
}

/**
 * The dev outbox: a switch for the browser suite, in the same spirit as JOLLIMO_DEV_STORE.
 *
 * It answers "sent" without a provider and without a network, so the invitation flow can be tested end
 * to end by somebody who has no mail account. It refuses a letter that is not a letter, so a test that
 * posts an empty one still sees the refusal rather than a false success.
 */
function outbox(letter: { to: string; subject: string; text: string }): MailResult {
  if (!letter.to?.trim() || !letter.subject?.trim() || !letter.text?.trim()) {
    return { ok: false, why: "refused", detail: "an empty letter" };
  }
  return { ok: true, id: "dev-outbox", providerStatus: 200 };
}

/** Send one letter, and say what happened. */
export async function sendMail(letter: { to: string; subject: string; text: string }): Promise<MailResult> {
  if (process.env.JOLLIMO_DEV_MAIL === "outbox") return outbox(letter);

  const key = mailKey();
  const from = process.env.MAIL_FROM?.trim() ?? "";
  if (!key || !from) return { ok: false, why: "not-configured" };

  // Resend's shape, and it is the shape of most of them: one POST, one key, one JSON body. Mailgun and
  // Postmark differ only in the URL and the field names, which is why MAIL_API_URL is a setting rather
  // than a constant — a provider that speaks this body is a configuration, not a code change.
  const endpoint = process.env.MAIL_API_URL?.trim() || "https://api.resend.com/emails";

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [letter.to], subject: letter.subject, text: letter.text }),
    });

    if (!res.ok) {
      // The status, never the key and never the body: a 401 usually means the key is wrong, 422 that the
      // from-address is not verified, 429 that somebody has been busy. The number is enough to act on.
      return { ok: false, why: "refused", detail: `the provider answered ${res.status}`, providerStatus: res.status };
    }

    const body = (await res.json().catch(() => ({}))) as { id?: string };
    return { ok: true, id: body.id, providerStatus: res.status };
  } catch {
    return { ok: false, why: "failed", detail: "the provider could not be reached" };
  }
}
