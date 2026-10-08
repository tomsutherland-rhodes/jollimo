"use server";

import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/auth";

// Signing out.
//
// It clears the Supabase session and sends you to the login page. With JOLLIMO_DEV_LOGIN set there
// is nothing to clear and you stay signed in — the dev login does not ask Supabase who you are, so
// there is no session to end. That is a local inconvenience, not a hole: the dev login cannot run
// in a production build.
export async function signOut() {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/login");
}
