import { promises as fs } from "node:fs";
import path from "node:path";
import type { TableName, Tables } from "@/lib/types";
import type { Row, Store, Where } from "./types";

// A file on disk. For running Jollimo on your own machine with no accounts anywhere.
// Not for more than one person at a time. Supabase is for that.

type Db = { [T in TableName]: Tables[T][] };

const EMPTY: Db = {
  accounts: [],
  events: [],
  seats: [],
  people: [],
  steps: [],
  money_lines: [],
  meetings: [],
  guests: [],
  suppliers: [],
  running_order: [],
  shopping_lines: [],
  plan_b: [],
  messages: [],
  chat_messages: [],
  chat_reads: [],
  fees: [],
  weekly_choices: [],
  ticket_tiers: [],
  ticket_orders: [],
  tickets: [],
};

const FILE = path.join(process.cwd(), ".data", "jollimo.json");

let cache: Db | null = null;
let writing: Promise<void> = Promise.resolve();

async function load(): Promise<Db> {
  if (cache) return cache;
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<Db>;
    cache = { ...EMPTY, ...parsed };
  } catch {
    cache = structuredClone(EMPTY);
  }
  return cache;
}

async function save(db: Db): Promise<void> {
  writing = writing.then(async () => {
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    const tmp = FILE + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(db, null, 2));
    await fs.rename(tmp, FILE);
  });
  return writing;
}

function matches<T extends TableName>(row: Row<T>, where?: Where<T>): boolean {
  if (!where) return true;
  for (const [k, v] of Object.entries(where)) {
    if ((row as unknown as Record<string, unknown>)[k] !== v) return false;
  }
  return true;
}

export const localStore: Store = {
  async list(table, where) {
    const db = await load();
    return db[table].filter((r) => matches(r, where)).map((r) => structuredClone(r)) as never;
  },
  async get(table, id) {
    const db = await load();
    const r = db[table].find((x) => x.id === id);
    return r ? (structuredClone(r) as never) : null;
  },
  async findOne(table, where) {
    const db = await load();
    const r = db[table].find((x) => matches(x, where));
    return r ? (structuredClone(r) as never) : null;
  },
  async insert(table, row) {
    const db = await load();
    (db[table] as unknown[]).push(structuredClone(row));
    await save(db);
    return row;
  },
  async insertMany(table, rows) {
    const db = await load();
    for (const row of rows) (db[table] as unknown[]).push(structuredClone(row));
    await save(db);
    return rows;
  },
  async update(table, id, patch) {
    const db = await load();
    const i = db[table].findIndex((x) => x.id === id);
    if (i < 0) throw new Error(`${table} ${id} not found`);
    const next = { ...db[table][i], ...patch };
    (db[table] as unknown[])[i] = next;
    await save(db);
    return structuredClone(next) as never;
  },
  async remove(table, id) {
    const db = await load();
    (db[table] as unknown[]) = (db[table] as { id: string }[]).filter((x) => x.id !== id);
    await save(db);
  },
};
