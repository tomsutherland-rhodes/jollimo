import { cookies } from "next/headers";
import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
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

// The service-role client. It is for the few things that are not about who is asking: making an
// invitation link for somebody who is not here yet, for instance. It must never be handed to a
// browser and it must never be used to answer "may this person do this".
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed");
  return createClient(url, service, { auth: { persistSession: false } });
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

/**
 * Who is here.
 *
 * Wrapped in React's cache() because a layout and the page inside it both need the answer, and
 * without this each one asks Supabase separately — a session refresh and an account lookup each
 * time. Per request, it is asked once; across requests, nothing is remembered, so signing out takes
 * effect immediately.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const dev = devLogin();
  if (dev) return { userId: DEV_LOGIN_ID, email: dev, account: await accountFor(DEV_LOGIN_ID, dev, dev.split("@")[0]) };

  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  const user = data.user;
  if (!user || !user.email) return null;
  const name = (user.user_metadata?.name as string | undefined) ?? user.email.split("@")[0];
  const account = await accountFor(user.id, user.email, name);
  return { userId: user.id, email: user.email, account };
});

/**
 * Signing in needs a link in an inbox, which makes every signed-in page impossible to look at on a
 * machine with no inbox. Put
 *
 *   JOLLIMO_DEV_LOGIN=you@example.com
 *
 * in .env.local and this returns that account instead of asking Supabase.
 *
 * Two things keep this from being a way in on a real site: it needs an environment variable to be
 * set, and it refuses to run in a production build. `next dev` only — `next start` sets
 * NODE_ENV=production, so even a local production build ignores it.
 */
function devLogin(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  const email = process.env.JOLLIMO_DEV_LOGIN?.trim().toLowerCase();
  return email ? email : null;
}

/** A stable id for the dev account, so its events survive a restart. A real uuid: the column is one. */
const DEV_LOGIN_ID = "00000000-0000-4000-8000-0000000000de";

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
