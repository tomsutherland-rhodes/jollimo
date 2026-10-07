import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getStore, type Account } from "@/lib/store";

// Who is here: whoever signed in by email link. There is no other way in, and nothing to fall back on.

export interface Session {
  userId: string;
  email: string;
  account: Account;
}

// The client the login page sends the link with and the callback trades the code for a session.
export async function supabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are needed");
  const jar = await cookies();
  return createServerClient(url, anon, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) jar.set(name, value, options);
        } catch {
          // Called from a server component. Middleware refreshes the session instead.
        }
      },
    },
  });
}

// Our canonical person id. The Supabase auth uid (user.id) is NOT the same thing: an account row may
// have been created with a different uuid, so whoever stores a user id stores session.account.id.
export async function accountFor(userId: string, email: string, name: string, isAdmin = false): Promise<Account> {
  const store = await getStore();
  const existing = await store.findOne("accounts", { id: userId });
  if (existing) return existing;
  const byEmail = await store.findOne("accounts", { email });
  if (byEmail) return byEmail;
  return store.insert("accounts", {
    id: userId,
    email,
    name,
    isAdmin,
    createdAt: now(),
  });
}

export async function getSession(): Promise<Session | null> {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  const user = data.user;
  if (!user || !user.email) return null;
  const name = (user.user_metadata?.name as string | undefined) ?? user.email.split("@")[0];
  const account = await accountFor(user.id, user.email, name);
  return { userId: user.id, email: user.email, account };
}

// For a page that cannot be read without somebody being here. The middleware keeps the session fresh;
// this is what turns "no session" into the login page rather than a page rendered for nobody.
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) {
    const { redirect } = await import("next/navigation");
    redirect("/login");
  }
  return s as Session;
}

// A verified Supabase user becomes our session. One place, so a person who has never been here before
// and one who has cannot end up on different paths.
export async function sessionForUser(userId: string, email: string, name?: string | null): Promise<Session> {
  const account = await accountFor(userId, email, name || email.split("@")[0]);
  return { userId: account.id, email: account.email, account };
}

function now(): string {
  return new Date().toISOString();
}
