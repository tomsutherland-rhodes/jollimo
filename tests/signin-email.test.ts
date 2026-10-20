import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ error: null as null | { code?: string; message: string }, calls: [] as unknown[] }));

vi.mock("@/lib/auth", () => ({
  supabaseServer: async () => ({
      auth: {
        signInWithOtp: async (input: unknown) => {
          h.calls.push(input);
        return { error: h.error };
      },
    },
  }),
}));

const { requestSignInEmail } = await import("@/lib/signin-email");

beforeEach(() => {
  h.error = null;
  h.calls.length = 0;
});

describe("requesting a sign-in email", () => {
  it("requests a link to the configured callback and returns accepted without claiming delivery", async () => {
    expect(await requestSignInEmail("invited@example.test")).toEqual({ ok: true });
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0]).toMatchObject({
      email: "invited@example.test",
      options: { emailRedirectTo: expect.stringContaining("/auth/callback") },
    });
  });

  it("returns only the provider error code, not the free-form error message", async () => {
    h.error = { code: "over_email_send_rate_limit", message: "private provider detail" };
    const result = await requestSignInEmail("invited@example.test");
    expect(result).toEqual({ ok: false, code: "over_email_send_rate_limit" });
    expect(JSON.stringify(result)).not.toContain("private provider detail");
  });

});
