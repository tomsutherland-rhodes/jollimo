import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

test("the live score loader and badge both include offline-synced reading", async () => {
  const accountId = "reader-1";
  const now = new Date().toISOString();
  const offlineBeat = { account_id: accountId, seconds: 60 * 60, at: now };
  const requests = [];

  const server = http.createServer((request, response) => {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    requests.push(url.pathname + decodeURIComponent(url.search));
    let rows = [];
    if (url.pathname === "/rest/v1/events") {
      const kind = url.searchParams.get("kind");
      if (kind === "eq.beat-offline" || kind === "in.(beat,beat-offline)") rows = [offlineBeat];
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(rows));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  process.env.SUPABASE_URL = base;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
  process.env.DOOR_ENV_FILE = "C:/__jollimo_no_such_env_file__";

  try {
    const { readingScorePayload } = await import("../lib/gateway.mjs");
    const payload = await readingScorePayload({ id: accountId, role: "pupil" }, "0");

    assert.equal(payload.rating, 2);
    assert.equal(payload.breakdown.minutes, 60);
    assert.equal(payload.breakdown.reading, 2);
    assert.equal(payload.readToday, true);
    assert.equal(payload.activeDays7, 1);
    assert.equal(payload.todayMinutes, 60);
    assert.ok(requests.some((url) => url.includes("/events?kind=eq.beat-offline")));
    assert.ok(requests.some((url) => url.includes("/events?kind=in.(beat,beat-offline)")));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
