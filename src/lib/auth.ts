import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { Account } from "@/lib/types";
import { getStore, mode, newId, now, type Where } from "@/lib/store";

// Who is here. On your own machine it is always Joe. With Supabase it is whoever signed in by email link.

const LOCAL_ACCOUNT_ID = "00000000-0000-4000-8000-000000000001";

export interface Session {
  userId: string;
  email: string;
  account: Account;
}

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

// Our canonical person id. The Supabase auth uid (user.id) is NOT the same thing: an account
// row may have been created with a different uuid, and people.user_id / events.account_id /
// done_by_user_id are all account ids. Always store session.account.id, never session.userId.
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
    stripeCustomerId: null,
    stripePaymentMethodId: null,
    stripeAccountId: null,
    stripeChargesEnabled: false,
    stripePayoutsEnabled: false,
    createdAt: now(),
  });
}

export async function getSession(): Promise<Session | null> {
  if (mode() === "local") {
    // On one machine you are the site owner, so you can see /admin.
    const account = await accountFor(LOCAL_ACCOUNT_ID, "joe@jollimo.local", "Joe", true);
    return { userId: account.id, email: account.email, account };
  }
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  const user = data.user;
  if (!user || !user.email) return null;
  const name = (user.user_metadata?.name as string | undefined) ?? user.email.split("@")[0];
  const account = await accountFor(user.id, user.email, name);
  return { userId: user.id, email: user.email, account };
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) {
    const { redirect } = await import("next/navigation");
    redirect("/login");
  }
  return s as Session;
}

// Give a signed-in person the seats they were invited to, matched on the email address the
// organiser typed. Idempotent: a row that already carries a login is left alone.
//
// A write, so it never runs from a page render. It runs when a session is created (the
// email-link callback, and /join), and from open() in app/e/[id]/actions.ts, which covers
// the other case: put in a seat after signing in, then doing anything at all with the event.
export async function attachLogin(session: Session, eventId?: string): Promise<number> {
  const store = await getStore();
  const where: Where<"people"> = { email: session.email.toLowerCase(), role: "seat" };
  if (eventId) where.eventId = eventId;
  let attached = 0;
  for (const p of await store.list("people", where)) {
    if (p.userId) continue;
    await store.update("people", p.id, { userId: session.account.id });
    attached++;
  }
  return attached;
}

// A verified Supabase user becomes our session: the account row, then every seat that was
// waiting for that email address. Used by the email-link callback and by /join, so a person
// who has never been here before and one who has cannot end up on different paths.
export async function sessionForUser(userId: string, email: string, name?: string | null): Promise<Session> {
  const account = await accountFor(userId, email, name || email.split("@")[0]);
  await attachLogin({ userId: account.id, email: account.email, account });
  return { userId: account.id, email: account.email, account };
}

export function isLocal(): boolean {
  return mode() === "local";
}

export { newId };
