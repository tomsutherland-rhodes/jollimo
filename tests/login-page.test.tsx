import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The way in, rendered for somebody who is not signed in.
//
// Only reachable from here: the browser harness runs with the development login, so /login always
// bounces a signed-in visitor and the page's own contents can never appear in a browser test.

const h = vi.hoisted(() => ({ session: null as null | { account: { id: string }; email: string } }));
const auth = vi.hoisted(() => ({ error: null as null | { code?: string; message: string }, calls: [] as unknown[] }));

vi.mock("@/lib/auth", () => ({
  getSession: async () => h.session,
  supabaseServer: async () => ({
    auth: { signInWithOtp: async (input: unknown) => { auth.calls.push(input); return { error: auth.error }; } },
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => undefined }),
}));

const { default: Login } = await import("@/app/login/page");

const txt = (html: string) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/&#x27;|&#39;/g, "'");

async function render(params: Record<string, string> = {}): Promise<string> {
  h.session = null;
  const ui = await Login({ searchParams: Promise.resolve(params) });
  return txt(renderToStaticMarkup(ui));
}

beforeEach(() => {
  auth.error = null;
  auth.calls.length = 0;
});

describe("the way in", () => {
  it("offers a real plan to somebody who has not decided yet", async () => {
    // A sign-in box is a wall to a person who has not made up their mind, and the app is at its most
    // convincing when a plan is readable. The sample is the one page that needs no account.
    const shown = await render();
    expect(shown).toContain("Look at a real plan first");
    expect(shown).toContain('href="/sample"');
  });

  it("keeps offering it when a link did not work", async () => {
    // The moment somebody is most likely to give up is the moment a link expired.
    const shown = await render({ err: "expired" });
    expect(shown).toContain("Look at a real plan first");
  });

  it("shows delivery diagnostics only when requested and distinguishes Supabase acceptance from inbox delivery", async () => {
    expect(await render()).not.toContain("data-mail-diagnostic");
    const shown = await render({ diag: "1", sent: "person@example.test" });
    expect(shown).toContain("data-mail-diagnostic");
    expect(shown).toContain("does not confirm inbox delivery");
    expect(shown).toContain("Sender configured: no");
  });

  it("does not render a false sent message when a provider error code is present", async () => {
    auth.error = { code: "over_email_send_rate_limit", message: "sensitive provider detail" };
    const shown = await render({ err: "over_email_send_rate_limit", diag: "1" });
    expect(shown).not.toContain("Now open your email");
    expect(shown).toContain("could not request a sign-in email right now");
    expect(shown).toContain("over_email_send_rate_limit");
    expect(shown).not.toContain("sensitive provider detail");
  });
});
