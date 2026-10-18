import { beforeEach, describe, expect, it } from "vitest";

// The compare-and-set write, and the one action that uses it.
//
// This is the fix for the failure a big event would find: forty guests answering one invitation in an
// evening, every answer rewriting the whole plan, and the last reader silently overwriting the others. Two
// writes that read the same version cannot both land, and the loser is told so rather than left believing
// it saved.

process.env.JOLLIMO_DEV_STORE = "memory";

const { getStore } = await import("@/lib/store");
const { savePlan } = await import("@/lib/planner/edit");
const { storedPlan } = await import("@/lib/planner/fromEvent");
const { toPlannerEvent } = await import("@/lib/events");
const { EVENT_ID } = await import("@/lib/store/fixture");

async function eventRow() {
  const store = await getStore();
  const row = await store.get("events", EVENT_ID);
  if (!row) throw new Error("the fixture event has gone");
  return row;
}

describe("the compare-and-set write", () => {
  it("lands when the row is still the one that was read", async () => {
    const store = await getStore();
    const row = await eventRow();

    const written = await store.compareAndUpdate("events", EVENT_ID, { rev: 1 }, { rev: row.rev });
    expect(written).not.toBeNull();
    expect(written?.rev).toBe(1);
  });

  it("refuses when it is not, and changes nothing", async () => {
    const store = await getStore();
    const before = await eventRow();

    // The version somebody else already moved past.
    const written = await store.compareAndUpdate("events", EVENT_ID, { rev: 99 }, { rev: 41 });
    expect(written).toBeNull();

    const after = await eventRow();
    expect(after.rev).toBe(before.rev);
  });

  it("refuses when the row carries no version at all, rather than treating absent as a match", async () => {
    const store = await getStore();
    // `paidAt` is null on the fixture, so asking for a different value cannot match — the same rule that
    // makes an absent `rev` a refusal.
    expect(await store.compareAndUpdate("events", EVENT_ID, { rev: 2 }, { paidAt: "2026-01-01T00:00:00.000Z" })).toBeNull();
  });
});

describe("a plan write with a version", () => {
  beforeEach(async () => {
    // Every test starts from a known version rather than from whatever the last one left.
    const store = await getStore();
    await store.update("events", EVENT_ID, { rev: 0 });
  });

  it("answers true when it lands, and moves the version on", async () => {
    const row = await eventRow();
    const pack = storedPlan(toPlannerEvent(row));

    expect(await savePlan(EVENT_ID, pack, {}, { rev: 0 })).toBe(true);
    expect((await eventRow()).rev).toBe(1);
  });

  it("answers false when somebody else got there first, so the caller can read again", async () => {
    const row = await eventRow();
    const pack = storedPlan(toPlannerEvent(row));

    // The stale version: another writer has already made it 1.
    const store = await getStore();
    await store.update("events", EVENT_ID, { rev: 7 });

    expect(await savePlan(EVENT_ID, pack, {}, { rev: 0 })).toBe(false);
    expect((await eventRow()).rev).toBe(7);
  });

  it("keeps the old behaviour when no version is given, which is every other call site", async () => {
    const row = await eventRow();
    const pack = storedPlan(toPlannerEvent(row));
    expect(await savePlan(EVENT_ID, pack)).toBe(true);
  });
});
