import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mailDiagnostic, mailReady, sendMail } from "@/lib/mail";

// The one place the app talks to a mail provider.
//
// What is being held to: it never throws, it says WHY when it could not send, and it never puts the key
// in an answer — a failure message that quotes a credential is a second leak in the logs.

const original = { ...process.env };

const letter = { to: "them@example.com", subject: "You are on it", text: "The plan." };

beforeEach(() => {
  delete process.env.MAIL_API_KEY;
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_FROM;
  delete process.env.MAIL_API_URL;
  delete process.env.JOLLIMO_DEV_MAIL;
  vi.unstubAllGlobals();
});

afterEach(() => {
  process.env = { ...original };
  vi.unstubAllGlobals();
});

describe("saying whether it can send at all", () => {
  it("is not ready with no key, and ready with one", () => {
    expect(mailReady()).toBe(false);
    process.env.MAIL_API_KEY = "key";
    expect(mailReady()).toBe(false);
    process.env.MAIL_FROM = "jollimo@example.com";
    expect(mailReady()).toBe(true);
  });

  // THE SHAPE OF A THREE-WEEK OUTAGE. The deployment had the key, in the name Resend's own documentation
  // tells you to use, and this file read only its own invented name — so the site said "mail is not set
  // up" on a project with a working credential in it, and nothing in any log said otherwise.
  it("is ready on the key under the provider's own name, which is how it will most often be set", () => {
    process.env.RESEND_API_KEY = "re_from_resend";
    process.env.MAIL_FROM = "Jollimo <hello@example.com>";

    expect(mailReady()).toBe(true);
    expect(mailDiagnostic().mode).toBe("provider");
  });

  it("names which variable it found, so a deployment with a key can be read from outside", () => {
    process.env.MAIL_FROM = "Jollimo <hello@example.com>";

    process.env.RESEND_API_KEY = "re_from_resend";
    expect(mailDiagnostic().keyFrom).toBe("RESEND_API_KEY");

    // Ours wins when both are set: it is the one this app's own .env.example documents.
    process.env.MAIL_API_KEY = "ours";
    expect(mailDiagnostic().keyFrom).toBe("MAIL_API_KEY");
  });

  it("reports only safe provider readiness facts", () => {
    expect(mailDiagnostic()).toEqual({
      configured: false,
      endpoint: null,
      fromConfigured: false,
      mode: "unconfigured",
      keyFrom: null,
    });
    process.env.MAIL_API_KEY = "secret-key";
    process.env.MAIL_FROM = "Jollimo <hello@example.test>";
    process.env.MAIL_API_URL = "https://mail.example.test/send";
    expect(mailDiagnostic()).toEqual({
      configured: true,
      endpoint: "https://mail.example.test/send",
      fromConfigured: true,
      mode: "provider",
      keyFrom: "MAIL_API_KEY",
    });
    expect(JSON.stringify(mailDiagnostic())).not.toContain("secret-key");
  });

  it("refuses without pretending, and does not touch the network", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await sendMail(letter)).toEqual({ ok: false, why: "not-configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("sending", () => {
  beforeEach(() => {
    process.env.MAIL_API_KEY = "sk-secret";
    process.env.MAIL_FROM = "jollimo@example.com";
  });

  it("posts the letter the provider expects, and keeps the id it answers with", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "msg-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await sendMail(letter)).toEqual({ ok: true, id: "msg-1", providerStatus: 200 });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(String(init.body))).toMatchObject({
      from: "jollimo@example.com",
      to: ["them@example.com"],
      subject: "You are on it",
      text: "The plan.",
    });
    // The key goes in the header and nowhere else.
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer sk-secret");
  });

  it("takes the endpoint from the environment, so a provider is a setting", async () => {
    process.env.MAIL_API_URL = "https://mail.example.test/send";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendMail(letter);
    expect((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[0]).toBe("https://mail.example.test/send");
  });

  it("says the provider refused it, with the status and not the key", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 401 })));

    const result = await sendMail(letter);
    expect(result).toEqual({ ok: false, why: "refused", detail: "the provider answered 401", providerStatus: 401 });
    expect(JSON.stringify(result)).not.toContain("sk-secret");
  });

  it("says so when the provider cannot be reached, rather than throwing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("getaddrinfo ENOTFOUND");
      }),
    );

    expect(await sendMail(letter)).toEqual({
      ok: false,
      why: "failed",
      detail: "the provider could not be reached",
    });
  });

  it("survives a provider that answers with something that is not json", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>ok</html>", { status: 200 })));
    expect(await sendMail(letter)).toEqual({ ok: true, id: undefined, providerStatus: 200 });
  });
});

describe("the dev outbox", () => {
  it("answers sent without a network, so the invitation flow is testable without a provider", async () => {
    process.env.JOLLIMO_DEV_MAIL = "outbox";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(mailReady()).toBe(true);
    expect(await sendMail(letter)).toEqual({ ok: true, id: "dev-outbox", providerStatus: 200 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still refuses an empty letter, so a broken test is not a false success", async () => {
    process.env.JOLLIMO_DEV_MAIL = "outbox";
    expect(await sendMail({ to: "", subject: "", text: "" })).toEqual({
      ok: false,
      why: "refused",
      detail: "an empty letter",
    });
  });
});
