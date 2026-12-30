import test from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// A fake PostgREST endpoint: nothing here touches the real shelf.
process.env.DOOR_ENV_FILE = join(dirname(fileURLToPath(import.meta.url)), "no-such-env-file.env");
process.env.SUPABASE_URL = "https://postgrest.test.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
const { restAll } = await import("../lib/store.mjs");

test("restAll pages past the 1,000-row PostgREST cap without duplicates or gaps", async () => {
  const dataset = Array.from({ length: 2500 }, (_, id) => ({ id }));
  const urls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    const parsed = new URL(String(url));
    const limit = Number(parsed.searchParams.get("limit"));
    const offset = Number(parsed.searchParams.get("offset"));
    return new Response(JSON.stringify(dataset.slice(offset, offset + limit)), { status: 200 });
  };
  try {
    const rows = await restAll("/notes?deleted_at=is.null&select=id&limit=5000&order=account_id.asc&order=unit.asc");
    assert.equal(rows.length, 2500);
    assert.deepEqual(rows.map((row) => row.id), dataset.map((row) => row.id));
    assert.equal(urls.length, 3);
    assert.ok(urls.every((url) => !url.includes("limit=5000")));
    assert.ok(urls[0].includes("limit=1000"));
    assert.ok(urls[0].includes("offset=0"));
    assert.ok(urls[2].includes("offset=2000"));
    const first = new URL(urls[0]);
    assert.deepEqual(first.searchParams.getAll("order"), ["account_id.asc,unit.asc"]);
  } finally {
    globalThis.fetch = original;
  }
});

test("restAll stops when an endpoint returns fewer than a full page", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify([{ id: 1 }, { id: 2 }]), { status: 200 });
  };
  try {
    const rows = await restAll("/notes?select=id");
    assert.equal(rows.length, 2);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = original;
  }
});
