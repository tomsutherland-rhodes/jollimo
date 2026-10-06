import { createClient } from "@supabase/supabase-js";
import { appUrl } from "@/lib/mail";

// A committee invitation is also an invitation to join.
//
// The link in the email is ours, not Supabase's, and it carries a token hash rather than a
// PKCE code. Two things went wrong with the old one, and both of them hit a person who had
// never been here before:
//
//   1. A PKCE code has to be exchanged by the same browser that asked for it, because the
//      verifier is a cookie in that browser. Ask for the link on a laptop and open it in a
//      phone's mail app and the exchange cannot work. There is no way through, so the person
//      goes round: email, sign-in page, email, sign-in page.
//   2. The old link dropped them on /welcome and asked them to type their email address. Type
//      the address the organiser did not have - a work address, a typo - and they are signed
//      in as a stranger with no seat, sent back to the email, round again.
//
// admin.generateLink makes the token and sends nothing: Jollimo sends the email itself, through
// Resend, in its own voice. /join verifies the hash, which needs no verifier cookie and no
// typing, so one press signs them in and lands them on the event. `invite` creates the auth
// user for someone who has never been here; `magiclink` is for someone who has, and Supabase
// refuses `invite` for an address that already exists, which is how we choose between them.

function admin() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export interface JoinLink {
  url: string;
  /** invite = they had no account and now have one; magiclink = they were already here. */
  kind: "invite" | "magiclink";
}

/**
 * A one-press link that signs this address in and lands it on `next`.
 * Null when Supabase is not configured, which is the case on your own machine: there are no
 * accounts there, and the caller falls back to the old welcome page.
 */
export async function joinLink(email: string, next: string): Promise<JoinLink | null> {
  const sb = admin();
  if (!sb || !email) return null;
  const redirectTo = `${appUrl()}/join?next=${encodeURIComponent(next)}`;
  for (const kind of ["invite", "magiclink"] as const) {
    try {
      const { data, error } = await sb.auth.admin.generateLink({ type: kind, email, options: { redirectTo } });
      const token = data?.properties?.hashed_token;
      if (error || !token) continue;
      const type = data?.properties?.verification_type ?? kind;
      const url = `${appUrl()}/join?token_hash=${encodeURIComponent(token)}&type=${encodeURIComponent(type)}&next=${encodeURIComponent(next)}`;
      return { url, kind };
    } catch {
      // A link the API would not make is never a reason to lose the seat we just filled. The
      // caller falls back to the welcome page, which still gets them in the slower way.
      continue;
    }
  }
  return null;
}
