import type { Store } from "./types";

export * from "./types";

// One store, and in production it is Postgres.
//
// There used to be two: a JSON file on disk for running the whole thing on one machine with no
// accounts anywhere, and Supabase for everybody else. The file knew how to hold twenty tables, and
// those twenty tables are the product. What is left is a login, and a login is not a local thing —
// so the switch, and the file, went with the rest of it.
//
// What is back is narrower than what went: an in-memory store, for development and for the browser
// tests, holding the three tables this app reads. It is not a product mode and it says so where it
// lives — see memory.ts. What it buys is the thing this project could not do before: run the app with
// a plan on it, in a browser, with no database and no account.

let store: Store | null = null;

export async function getStore(): Promise<Store> {
  if (store) return store;
  if (storeMode() === "memory") {
    const { memoryStore } = await import("./memory");
    store = memoryStore;
    return store;
  }
  const { supabaseStore } = await import("./supabase");
  store = supabaseStore;
  return store;
}

/**
 * Which store this process talks to.
 *
 * Postgres, unless JOLLIMO_DEV_STORE=memory is set — and that is refused in a production build the
 * same way the development login is, because a store that lives in one server process is a plaything
 * rather than a product: two requests are two processes, and neither would see the other's writes.
 */
export function storeMode(): "memory" | "supabase" {
  if (process.env.NODE_ENV === "production") return "supabase";
  return process.env.JOLLIMO_DEV_STORE === "memory" ? "memory" : "supabase";
}
