import { seed } from "./fixture";
import type { Row, Store, TableName, Where } from "./types";

// A store that lives in the server process.
//
// Three tables, one process, no network. It exists so the app can be run — and driven by a browser —
// with no database and no account, which is the difference between being able to test the board's
// gestures and being able to describe them. The product this replaced had something similar (a JSON
// file on disk) and it was deleted with the rest of that product, for a good reason: a store in a
// process is not a product, because in production two requests are two processes and neither sees the
// other's writes. So this one is refused in a production build, the same way the dev login is, and it
// holds only the tables this app actually reads.
//
// It answers the same interface as Postgres, including the two things above it depend on: rows come
// out in created_at order, and they are COPIES — a caller that mutates what it was handed does not
// reach into the store, which is what a database gives you for free and what a plain object would not.

type Database = { [T in TableName]: Row<T>[] };

// THE DATA LIVES ON globalThis, and that is not a trick for its own sake.
//
// `next dev` gives routes their own module registries, so a module-level store can be one store PER
// ROUTE — a page that reads an event and the action that writes it looking at two different fixtures,
// a save that appears to work and is gone by the next navigation, and a reset route that resets a copy
// nothing else is using. That is the same reason the deleted product kept its local mode in a FILE on
// disk, and the same reason Prisma clients are parked on globalThis in development. One process, one
// store, whichever module graph asks for it.
const KEY = "__jollimoMemoryStore";

type Holder = typeof globalThis & { [KEY]?: Database };

function db(): Database {
  const holder = globalThis as Holder;
  if (!holder[KEY]) holder[KEY] = seed() as Database;
  return holder[KEY];
}

/** Back to the fixture. The dev-only reset route calls this so one test is not the next test's start. */
export function resetMemoryStore(): void {
  (globalThis as Holder)[KEY] = seed() as Database;
}

/**
 * Every table empty, which is the other thing a test has to be able to arrange.
 *
 * The fixture always has an event in it, so without this the app can never be met the way a new person
 * meets it: nothing yet, and a front door with nothing to send them to. Only the dev reset route calls
 * it, and only in memory mode.
 */
export function emptyMemoryStore(): void {
  (globalThis as Holder)[KEY] = { events: [], people: [], accounts: [] } as Database;
}

function matches<T extends TableName>(row: Row<T>, where: Where<T>): boolean {
  return Object.entries(where).every(
    ([key, value]) => (row as unknown as Record<string, unknown>)[key] === value,
  );
}

/** Oldest first, which is what every list in the app is written against. */
function byCreatedAt<T extends TableName>(rows: readonly Row<T>[]): Row<T>[] {
  return [...rows].sort((a, b) => {
    const left = String((a as { createdAt?: string }).createdAt ?? "");
    const right = String((b as { createdAt?: string }).createdAt ?? "");
    return left < right ? -1 : left > right ? 1 : 0;
  });
}

export const memoryStore: Store = {
  async list(table, where) {
    const rows = db()[table] as Row<typeof table>[];
    const found = where ? rows.filter((row) => matches(row, where)) : rows;
    return byCreatedAt(found).map((row) => structuredClone(row)) as never;
  },

  async get(table, id) {
    const rows = db()[table] as { id: string }[];
    const row = rows.find((candidate) => candidate.id === id);
    return row ? (structuredClone(row) as never) : null;
  },

  async findOne(table, where) {
    const rows = db()[table] as Row<typeof table>[];
    const row = rows.find((candidate) => matches(candidate, where));
    return row ? (structuredClone(row) as never) : null;
  },

  async insert(table, row) {
    const rows = db()[table] as { id: string }[];
    const id = (row as { id: string }).id;
    // The column is a primary key, so this is the database refusing rather than the store being
    // careful — and a second row with an id that is already there is always a bug above.
    if (rows.some((candidate) => candidate.id === id)) {
      throw new Error(`${table}: a row with id ${id} is already there`);
    }
    rows.push(structuredClone(row) as never);
    return structuredClone(row) as never;
  },

  async insertMany(table, rowsIn) {
    const out: Row<typeof table>[] = [];
    for (const row of rowsIn) out.push(await this.insert(table, row));
    return out as never;
  },

  async update(table, id, patch) {
    const rows = db()[table] as { id: string }[];
    const at = rows.findIndex((candidate) => candidate.id === id);
    if (at === -1) throw new Error(`${table}: no row with id ${id}`);
    rows[at] = { ...rows[at], ...structuredClone(patch) } as never;
    return structuredClone(rows[at]) as never;
  },

  async compareAndUpdate(table, id, patch, expect) {
    const rows = db()[table] as { id: string }[];
    const at = rows.findIndex((candidate) => candidate.id === id);
    if (at === -1) return null as never;

    // Every expected field has to still be what the caller read. A field the row does not carry cannot
    // match, which is the honest answer: a caller comparing a version this row never had is not comparing
    // the row it read.
    const row = rows[at] as Record<string, unknown>;
    for (const [key, wanted] of Object.entries(expect as Record<string, unknown>)) {
      if (row[key] !== wanted) return null as never;
    }

    rows[at] = { ...rows[at], ...structuredClone(patch) } as never;
    return structuredClone(rows[at]) as never;
  },

  async remove(table, id) {
    const rows = db()[table] as { id: string }[];
    const at = rows.findIndex((candidate) => candidate.id === id);
    if (at !== -1) rows.splice(at, 1);
  },
};
