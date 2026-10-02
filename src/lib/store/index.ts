import type { Store } from "./types";

export * from "./types";

export type Mode = "local" | "supabase";

export function mode(): Mode {
  return process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL ? "supabase" : "local";
}

let store: Store | null = null;

export async function getStore(): Promise<Store> {
  if (store) return store;
  if (mode() === "supabase") {
    const { supabaseStore } = await import("./supabase");
    store = supabaseStore;
  } else {
    const { localStore } = await import("./local");
    store = localStore;
  }
  return store;
}
