import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { supabaseServer, accountFor } from "@/lib/auth";
import { getStore } from "@/lib/store";

// Back from the email link. Trade the code for a session, then attach this login to any seat it was invited to.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const jar = await cookies();
  const remembered = jar.get("jollimo_next")?.value;
  const next = url.searchParams.get("next") ?? (remembered && remembered.startsWith("/") ? remembered : "/");
  if (remembered) jar.delete("jollimo_next");
  if (code) {
    const sb = await supabaseServer();
    const { data } = await sb.auth.exchangeCodeForSession(code);
    const user = data.user;
    if (user?.email) {
      const store = await getStore();
      // Attach the account id, not the auth uid: people.user_id lives in the accounts id space.
      const account = await accountFor(user.id, user.email, user.email.split("@")[0]);
      const people = await store.list("people", { email: user.email.toLowerCase(), role: "seat" });
      for (const p of people) if (!p.userId) await store.update("people", p.id, { userId: account.id });
    }
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
