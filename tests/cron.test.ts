import { describe, expect, it } from "vitest";
import { cronVerdict } from "@/lib/cron";

// Who is allowed to make the digest send mail, and what happens when nobody has switched it on.
//
// This cost a support question: the cron fired at 07:00 with no secret configured, the route answered 401, and
// Vercel reported a failed job every morning for a feature that was off. An unconfigured feature is not an
// authorisation failure — it is a healthy cron with nothing to do — and the three cases are worth pinning
// because two of them look identical from the outside (nothing is sent) and must NOT be identical to a monitor.

describe("who may run the digest", () => {
  it("says it is not configured when there is no secret, rather than refusing", () => {
    expect(cronVerdict(undefined, null)).toBe("not-configured");
    expect(cronVerdict("", "Bearer anything")).toBe("not-configured");
    expect(cronVerdict("   ", "Bearer ")).toBe("not-configured");
  });

  it("refuses a caller with the wrong key, once a key exists", () => {
    expect(cronVerdict("s3cret", null)).toBe("not-authorised");
    expect(cronVerdict("s3cret", "Bearer wrong")).toBe("not-authorised");
    expect(cronVerdict("s3cret", "s3cret")).toBe("not-authorised");
    expect(cronVerdict("s3cret", "bearer s3cret")).toBe("not-authorised");
  });

  it("lets the schedule through when the keys match exactly", () => {
    expect(cronVerdict("s3cret", "Bearer s3cret")).toBe("ok");
    // A secret pasted with a trailing newline is the ordinary mistake, and must still work.
    expect(cronVerdict("s3cret\n", "Bearer s3cret")).toBe("ok");
  });
});
