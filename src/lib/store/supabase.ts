import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Row, Store, TableName, Where } from "./types";

// Supabase, Singapore region. The server talks to it with the service key, so this client is never
// handed to a browser. Columns are snake_case in Postgres and camelCase here.

let client: SupabaseClient | null = null;

function sb(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed");
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

// Columns are snake_case in Postgres and camelCase in the app.
function toSnake(s: string): string {
  return s.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());
}
function toCamel(s: string): string {
  return s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}
function rowOut(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[toSnake(k)] = v;
  return out;
}
function rowIn(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[toCamel(k)] = v;
  return out;
}

function fail(table: string, error: { message: string } | null): never {
  throw new Error(`${table}: ${error?.message ?? "unknown error"}`);
}

export const supabaseStore: Store = {
  async list(table, where) {
    let q = sb().from(table).select("*").order("created_at", { ascending: true });
    for (const [k, v] of Object.entries(where ?? {})) q = q.eq(toSnake(k), v as never);
    const { data, error } = await q;
    if (error) fail(table, error);
    return (data ?? []).map(rowIn) as never;
  },
  async get(table, id) {
    const { data, error } = await sb().from(table).select("*").eq("id", id).maybeSingle();
    if (error) fail(table, error);
    return data ? (rowIn(data) as never) : null;
  },
  async findOne(table, where) {
    let q = sb().from(table).select("*").limit(1);
    for (const [k, v] of Object.entries(where)) q = q.eq(toSnake(k), v as never);
    const { data, error } = await q.maybeSingle();
    if (error) fail(table, error);
    return data ? (rowIn(data) as never) : null;
  },
  async insert(table, row) {
    const { data, error } = await sb().from(table).insert(rowOut(row as never)).select("*").single();
    if (error) fail(table, error);
    return rowIn(data) as never;
  },
  async insertMany(table, rows) {
    if (rows.length === 0) return rows;
    const { data, error } = await sb()
      .from(table)
      .insert(rows.map((r) => rowOut(r as never)))
      .select("*");
    if (error) fail(table, error);
    return (data ?? []).map(rowIn) as never;
  },
  async update(table, id, patch) {
    const { data, error } = await sb().from(table).update(rowOut(patch as never)).eq("id", id).select("*").single();
    if (error) fail(table, error);
    return rowIn(data) as never;
  },

  /**
   * The compare-and-set write: the update is filtered by the fields the caller read, so a row that has
   * moved on since answers with no rows rather than overwriting whatever is there now. `maybeSingle()` is
   * what makes "nothing matched" an answer instead of an error — PostgREST's `single()` treats zero rows
   * as a failure, and a lost race is not a failure, it is a lost race.
   */
  async compareAndUpdate(table, id, patch, expect) {
    let query = sb().from(table).update(rowOut(patch as never)).eq("id", id);
    for (const [column, value] of Object.entries(rowOut(expect as never))) {
      query = query.eq(column, value as never);
    }

    const { data, error } = await query.select("*").maybeSingle();
    if (error) fail(table, error);
    return data ? (rowIn(data) as never) : (null as never);
  },
  async remove(table, id) {
    const { error } = await sb().from(table).delete().eq("id", id);
    if (error) fail(table, error);
  },
};

export type { Row, Where, TableName };
