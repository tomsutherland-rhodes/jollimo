import { expect, test } from "@playwright/test";

// Which build is live, answered by the build.
//
// This exists because "is the thing I pushed actually running?" was, twice, a question I could not answer
// from outside the deployment: a 200 proves nothing (the previous deployment answers too), and a CSS chunk
// name is a content hash that survives builds which do not touch that file. Here the deployment states its
// own commit.

test("the deployment says which commit it is running", async ({ request }) => {
  const response = await request.get("/api/version");

  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");

  const body = (await response.json()) as Record<string, unknown>;
  // The field is always there; its value is null locally, where Vercel sets nothing.
  expect(Object.keys(body)).toEqual(
    expect.arrayContaining(["commit", "message", "branch", "environment", "deployment"]),
  );
  expect(body.commit === null || typeof body.commit === "string").toBe(true);
  // Never a secret: this endpoint is public, and these four fields are all it may ever carry.
  expect(JSON.stringify(body)).not.toMatch(/key|secret|token|password/i);
});
