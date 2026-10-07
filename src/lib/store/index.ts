import type { Store } from "./types";

export * from "./types";

// One store, and it is Postgres.
//
// There used to be two: a JSON file on disk for running the whole thing on one machine with no
// accounts anywhere, and Supabase for everybody else. The file knew how to hold twenty tables, and
// those twenty tables are the product. What is left is a login, and a login is not a local thing —
// so the switch, and the file, went with the rest of it.

let store: Store | null = null;

export async function getStore(): Promise<Store> {
  if (store) return store;
  const { supabaseStore } = await import("./supabase");
  store = supabaseStore;
  return store;
}
